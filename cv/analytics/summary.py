"""
Match statistics built on the dashboard's calculation helpers, so the web app
and `dashboard/app.py` report the same numbers from the same points data.
"""

from __future__ import annotations

import math
from typing import Any

from dashboard.calculations import (
    analyze_match,
    get_coordinates,
    get_player_shots,
    get_valid_shots,
)

PLAYERS = ("player_1", "opponent")


def landing_grid(x_values: list[float], y_values: list[float]) -> list[list[float]]:
    """
    3x3 percentage grid matching dashboard.calculations.plot_heatmap.

    grid[depth][width]: depth 0 = near the net, 2 = near the baseline;
    width 0 = receiver's left, 2 = receiver's right. Only landings inside the
    court (0..1 on both axes) count, like hist2d's range in plot_heatmap.
    """
    counts = [[0, 0, 0] for _ in range(3)]
    total = 0
    for x, y in zip(x_values, y_values):
        if not (0.0 <= x <= 1.0 and 0.0 <= y <= 1.0):
            continue
        col = min(int(x * 3), 2)
        row = min(int(y * 3), 2)
        counts[row][col] += 1
        total += 1
    if total == 0:
        return [[0.0] * 3 for _ in range(3)]
    return [[round(c / total * 100, 1) for c in row] for row in counts]


def _player_shot_stats(shots: list[dict]) -> dict[str, Any]:
    speeds = [s["speed_kmh"] for s in shots if s.get("speed_kmh")]
    landed = [s for s in shots if s.get("landing_x") is not None]
    out = [s for s in landed if s.get("result") == "out"]
    by_type: dict[str, int] = {}
    for s in shots:
        by_type[s["shot_type"]] = by_type.get(s["shot_type"], 0) + 1
    return {
        "shots": len(shots),
        "landings_tracked": len(landed),
        "out": len(out),
        "in_percentage": (
            round((len(landed) - len(out)) / len(landed) * 100, 1) if landed else None
        ),
        "avg_speed_kmh": round(sum(speeds) / len(speeds), 1) if speeds else None,
        "max_speed_kmh": max(speeds) if speeds else None,
        "shot_types": by_type,
    }


def summarize(analysis: dict[str, Any]) -> dict[str, Any]:
    """Compute the summary shown in the web app from an analysis payload."""
    points = analysis.get("points", [])
    match_data = {"points": points}

    base = analyze_match(match_data) if points else {
        "total_points": 0,
        "wins": 0,
        "losses": 0,
        "average_rally_length": 0,
    }
    unknown = sum(1 for p in points if p.get("outcome") not in ("won", "lost"))

    all_shots = [s for p in points for s in p.get("shots", [])]
    valid_shots = get_valid_shots(match_data) if points else []

    players: dict[str, Any] = {}
    movement = analysis.get("movement", {})
    for key in PLAYERS:
        player_valid = get_player_shots(valid_shots, key)
        x_values, y_values = get_coordinates(player_valid)
        stats = _player_shot_stats([s for s in all_shots if s["hitter"] == key])
        stats["landing_grid"] = landing_grid(x_values, y_values)
        stats["landings"] = [
            {"x": x, "y": y} for x, y in zip(x_values, y_values)
        ]
        stats["movement"] = movement.get(key)
        players[key] = stats

    rally_lengths = [p["rally_length"] for p in points]
    return {
        "total_points": base["total_points"],
        "wins": base["wins"],
        "losses": base["losses"],
        "unknown_outcomes": unknown,
        "average_rally_length": round(base["average_rally_length"], 2),
        "longest_rally": max(rally_lengths) if rally_lengths else 0,
        "total_shots": len(all_shots),
        "valid_landings": len(valid_shots),
        "players": players,
    }


def movement_stats(
    positions: list[tuple[float, float] | None],
    times_s: list[float],
    *,
    smooth: int = 7,
    max_step_m: float = 1.5,
    grid_cols: int = 8,
    grid_rows: int = 16,
) -> dict[str, Any] | None:
    """
    Distance covered, speed and a coarse position heatmap for one player.

    positions are court-space meters per sample (None when not tracked).
    The heatmap covers the full court plus 5.5 m behind each baseline and 3 m
    outside each doubles sideline (same area as the web app's court view).
    """
    idx = [i for i, p in enumerate(positions) if p is not None]
    if len(idx) < 2:
        return None

    # Moving-average smoothing over tracked samples to remove box jitter.
    xs = [positions[i][0] for i in idx]
    ys = [positions[i][1] for i in idx]
    half = smooth // 2
    sx, sy = [], []
    for k in range(len(idx)):
        lo, hi = max(0, k - half), min(len(idx), k + half + 1)
        sx.append(sum(xs[lo:hi]) / (hi - lo))
        sy.append(sum(ys[lo:hi]) / (hi - lo))

    distance = 0.0
    max_speed = 0.0
    for k in range(1, len(idx)):
        step = math.hypot(sx[k] - sx[k - 1], sy[k] - sy[k - 1])
        dt = times_s[idx[k]] - times_s[idx[k - 1]]
        if step > max_step_m or dt <= 0:
            continue
        distance += step
        max_speed = max(max_speed, step / dt)

    duration = times_s[idx[-1]] - times_s[idx[0]]
    x_min, x_max = -3.0, 13.97
    y_min, y_max = -5.5, 29.27
    grid = [[0] * grid_cols for _ in range(grid_rows)]
    for x, y in zip(sx, sy):
        c = int((x - x_min) / (x_max - x_min) * grid_cols)
        r = int((y - y_min) / (y_max - y_min) * grid_rows)
        if 0 <= c < grid_cols and 0 <= r < grid_rows:
            grid[r][c] += 1
    total = sum(map(sum, grid)) or 1

    return {
        "distance_m": round(distance, 1),
        "avg_speed_kmh": round(distance / duration * 3.6, 1) if duration > 0 else None,
        "max_speed_kmh": round(max_speed * 3.6, 1),
        "avg_position": [round(sum(sx) / len(sx), 2), round(sum(sy) / len(sy), 2)],
        "position_grid": {
            "x_range": [x_min, x_max],
            "y_range": [y_min, y_max],
            "cells": [[round(v / total * 100, 1) for v in row] for row in grid],
        },
    }
