"""
Model-free tests for court mapping, event detection and stats.

Run: backend/.venv/bin/python -m pytest tests
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pytest

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT))

from cv.analytics.events import detect_events  # noqa: E402
from cv.analytics.summary import landing_grid, movement_stats, summarize  # noqa: E402
from cv.court.geometry import (  # noqa: E402
    COURT_KEYPOINTS_M,
    CourtMapper,
    is_in_singles,
    to_receiver_coordinates,
)

# Keypoints detected on a real 1080p broadcast frame.
KEYPOINTS = [
    [574, 307], [1337, 306], [356, 848], [1559, 848], [669, 307], [507, 848],
    [1241, 307], [1408, 848], [643, 392], [1269, 392], [558, 673], [1358, 672],
    [955, 392], [957, 673],
]
FPS = 30.0


@pytest.fixture(scope="module")
def mapper() -> CourtMapper:
    return CourtMapper(KEYPOINTS)


def test_homography_maps_keypoints_to_court(mapper: CourtMapper) -> None:
    assert mapper.reprojection_error_m < 0.1
    for (ix, iy), (cx, cy) in zip(KEYPOINTS, COURT_KEYPOINTS_M):
        x, y = mapper.to_court((ix, iy))
        assert x == pytest.approx(cx, abs=0.15)
        assert y == pytest.approx(cy, abs=0.15)
        back = mapper.to_image((cx, cy))
        # Detected keypoints are a few pixels noisy, so the round trip is too.
        assert back[0] == pytest.approx(ix, abs=6)
        assert back[1] == pytest.approx(iy, abs=6)


def test_receiver_coordinates() -> None:
    # Deep in the far court, on camera-right: far player's left baseline corner.
    rx, ry = to_receiver_coordinates(9.6, 0.0)
    assert rx == pytest.approx(0.0, abs=1e-3)
    assert ry == pytest.approx(1.0, abs=1e-3)
    # Near court, just past the net on camera-left: near player's left, at the net.
    rx, ry = to_receiver_coordinates(1.37, 11.885)
    assert rx == pytest.approx(0.0, abs=1e-3)
    assert ry == pytest.approx(0.0, abs=1e-3)
    assert is_in_singles(5.0, 20.0)
    assert not is_in_singles(0.5, 20.0)
    assert not is_in_singles(5.0, 24.5)


def test_landing_grid_matches_plot_heatmap_bins() -> None:
    grid = landing_grid([0.1, 0.9, 0.9, 1.2], [0.1, 0.9, 0.8, 0.5])
    assert grid[0][0] == pytest.approx(33.3, abs=0.1)
    assert grid[2][2] == pytest.approx(66.7, abs=0.1)
    assert sum(map(sum, grid)) == pytest.approx(100, abs=0.2)


def _px_per_meter(mapper: CourtMapper, x: float, y: float) -> float:
    a = np.array(mapper.to_image((x, y)))
    b = np.array(mapper.to_image((x + 1.0, y)))
    return float(np.linalg.norm(b - a))


def _simulate_rally(mapper: CourtMapper):
    """
    Near player serves from (6, 24.5), ball bounces at (4, 3) in the far
    court, far player returns from (4.5, -0.5), ball bounces out wide at
    (11.5, 18) in the near court. Ball height follows gravity, and the
    on-screen position is the court point raised by height x local scale.
    """
    g = 9.81
    flights = [
        # (from, to, bounce, hitter, contact height)
        ((6.0, 24.5), (4.5, -0.5), (4.0, 3.0), 1, 1.0),
        ((4.5, -0.5), (11.6, 21.5), (11.5, 18.0), 2, 1.0),
    ]
    lead_in = 15  # samples of ball toss before the serve
    ball: list[dict | None] = [None] * lead_in
    hit_samples = []
    bounce_samples = []

    for start, end, bounce, _hitter, h0 in flights:
        t1 = 0.8  # seconds to bounce
        t2 = 0.4  # seconds from bounce to next contact
        # Initial vertical speed so the ball reaches 0 at t1.
        vz0 = (0.5 * g * t1**2 - h0) / t1
        # After bounce: lose energy, rise back to contact height at t2.
        vz1 = (h0 + 0.5 * g * t2**2) / t2
        hit_samples.append(len(ball))
        n1 = int(round(t1 * FPS))
        n2 = int(round(t2 * FPS))
        for k in range(n1 + n2):
            if k < n1:
                t = k / FPS
                f = t / t1
                gx = start[0] + (bounce[0] - start[0]) * f
                gy = start[1] + (bounce[1] - start[1]) * f
                h = max(0.0, h0 + vz0 * t - 0.5 * g * t * t)
            else:
                if k == n1:
                    bounce_samples.append(len(ball))
                t = (k - n1) / FPS
                f = t / t2
                gx = bounce[0] + (end[0] - bounce[0]) * f
                gy = bounce[1] + (end[1] - bounce[1]) * f
                h = max(0.0, vz1 * t - 0.5 * g * t * t)
            ix, iy = mapper.to_image((gx, gy))
            iy -= h * _px_per_meter(mapper, gx, gy)
            ball.append({"x": ix, "y": iy, "conf": 0.9, "interpolated": False})
    ball.extend([None] * 70)  # ball gone: point over

    def box_at(court_xy: tuple[float, float], height_px: float) -> list[float]:
        fx, fy = mapper.to_image(court_xy)
        return [fx - height_px * 0.25, fy - height_px, fx + height_px * 0.25, fy]

    near_box = box_at((6.0, 24.5), 200)
    far_box = box_at((4.5, -0.5), 110)
    players = [
        [
            {"track_id": 1, "bbox": near_box},
            {"track_id": 2, "bbox": far_box},
        ]
        for _ in ball
    ]
    times = [i / FPS for i in range(len(ball))]
    return ball, players, times, hit_samples, bounce_samples


def test_detects_hits_bounces_and_point(mapper: CourtMapper) -> None:
    ball, players, times, hit_samples, bounce_samples = _simulate_rally(mapper)
    result = detect_events(ball, players, times, mapper, video_duration_s=times[-1])

    assert [h.player for h in result.hits] == [1, 2]
    for hit, expected in zip(result.hits, hit_samples):
        assert abs(hit.sample - expected) <= 3

    assert len(result.bounces) == 2
    for bounce, expected in zip(result.bounces, bounce_samples):
        assert abs(bounce.sample - expected) <= 2
    first, second = result.bounces
    assert first.court_xy[0] == pytest.approx(4.0, abs=0.6)
    assert first.court_xy[1] == pytest.approx(3.0, abs=1.0)
    assert second.court_xy[0] == pytest.approx(11.5, abs=0.6)

    assert len(result.points) == 1
    point = result.points[0]
    assert point["rally_length"] == 2
    assert point["shots"][0]["shot_type"] == "serve"
    assert point["shots"][0]["result"] == "in_play"
    assert point["shots"][1]["result"] == "out"
    # P2's return went out wide, so P1 (player_1) won the point.
    assert point["outcome"] == "won"
    assert point["outcome_reason"] == "out"


def test_summary_uses_dashboard_calculations(mapper: CourtMapper) -> None:
    ball, players, times, *_ = _simulate_rally(mapper)
    result = detect_events(ball, players, times, mapper, video_duration_s=times[-1])
    summary = summarize({"points": result.points, "movement": {}})
    assert summary["total_points"] == 1
    assert summary["wins"] == 1
    assert summary["players"]["player_1"]["shots"] == 1
    assert summary["players"]["opponent"]["out"] == 1
    assert summary["players"]["opponent"]["in_percentage"] == 0.0


def test_movement_stats_distance() -> None:
    # Walk 5 m in a straight line over 5 s at 30 fps.
    n = 151
    positions = [(5.0, 24.0 - 5.0 * i / (n - 1)) for i in range(n)]
    times = [i / FPS for i in range(n)]
    stats = movement_stats(positions, times)
    assert stats is not None
    assert stats["distance_m"] == pytest.approx(5.0, abs=0.3)
    assert stats["avg_speed_kmh"] == pytest.approx(3.6, abs=0.3)
