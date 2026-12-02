"""
Turn per-frame ball + player tracks into tennis events: hits, bounces,
shots and points.

Heuristics (single broadcast-style camera behind the near baseline):

* Hit by the near player: ball's screen motion flips from moving down
  (toward camera) to moving up, close to the near player's box.
* Hit by the far player: screen motion flips from up to down, close to the
  far player's box.
* Bounce: between two hits, the ball's vertical screen velocity drops sharply
  (most negative acceleration). On both halves of the court a bounce turns a
  falling ball into a rising one, which always pushes screen-y upward.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np

from cv.court.geometry import (
    CENTER_X,
    NET_Y,
    CourtMapper,
    court_side,
    is_in_singles,
    to_receiver_coordinates,
)

PLAYER_KEYS = {1: "player_1", 2: "opponent"}


@dataclass
class EventConfig:
    smooth_window: int = 5
    # Ball must keep its new direction for this many samples to count as a hit.
    min_direction_samples: int = 4
    # Hit must happen within this many pixels of the player's box, scaled by
    # box height (plus a floor in pixels).
    hit_box_margin_ratio: float = 0.9
    hit_box_margin_min_px: float = 70.0
    # If the ball is lost before reaching the net, it must have travelled at
    # least this far after the hit.
    min_hit_travel_px: float = 120.0
    # A point whose first hit is this close to the video start probably began
    # before the recording, so its first shot is not labelled a serve.
    serve_min_start_s: float = 0.5
    # Ignore bounce candidates this close to a hit.
    bounce_hit_exclusion_s: float = 0.15
    # Minimum drop in screen-y velocity (px per second^2 scaled) for a bounce.
    min_bounce_accel: float = 1500.0
    # Split points when the ball disappears for longer than this.
    point_gap_s: float = 1.6
    # Treat a point as cut off by the video if it ends this close to the end.
    video_end_margin_s: float = 0.6
    out_margin_m: float = 0.05


@dataclass
class Hit:
    sample: int
    player: int  # 1 = near, 2 = far


@dataclass
class Bounce:
    sample: int
    image_xy: tuple[float, float]
    court_xy: tuple[float, float]


@dataclass
class EventResult:
    hits: list[Hit] = field(default_factory=list)
    bounces: list[Bounce] = field(default_factory=list)
    points: list[dict] = field(default_factory=list)


def _rolling_mean(values: np.ndarray, window: int) -> np.ndarray:
    if window <= 1 or len(values) < window:
        return values.copy()
    kernel = np.ones(window) / window
    padded = np.pad(values, (window // 2, window - 1 - window // 2), mode="edge")
    return np.convolve(padded, kernel, mode="valid")


def _segments(ball: list[dict | None]) -> list[tuple[int, int]]:
    """Contiguous runs of samples that have a ball position."""
    runs = []
    start = None
    for i, b in enumerate(ball):
        if b is not None and start is None:
            start = i
        elif b is None and start is not None:
            runs.append((start, i - 1))
            start = None
    if start is not None:
        runs.append((start, len(ball) - 1))
    return runs


def _box_distance(point: tuple[float, float], bbox: list[float]) -> float:
    x, y = point
    x1, y1, x2, y2 = bbox
    dx = max(x1 - x, 0.0, x - x2)
    dy = max(y1 - y, 0.0, y - y2)
    return math.hypot(dx, dy)


def _player_box(frame_players: list[dict], player: int) -> list[float] | None:
    for p in frame_players:
        if p["track_id"] == player:
            return p["bbox"]
    return None


def detect_hits(
    ball: list[dict | None],
    players: list[list[dict]],
    mapper: CourtMapper,
    cfg: EventConfig,
) -> list[Hit]:
    hits: list[Hit] = []
    net_y = mapper.to_image((CENTER_X, NET_Y))[1]
    for start, end in _segments(ball):
        if end - start + 1 < cfg.min_direction_samples * 2:
            continue
        ys = np.array([ball[i]["y"] for i in range(start, end + 1)], dtype=float)
        ys = _rolling_mean(ys, cfg.smooth_window)
        vy = np.diff(ys)
        n = cfg.min_direction_samples

        last_hit = -10_000
        for k in range(n, len(vy) - n + 1):
            before = vy[k - n : k]
            after = vy[k : k + n]
            if np.all(before > 0) and np.all(after < 0):
                player = 1  # moving down then up: near player hit
            elif np.all(before < 0) and np.all(after > 0):
                player = 2  # moving up then down: far player hit
            else:
                continue

            # Turning point = sample with extreme y around k.
            lo, hi = max(0, k - n), min(len(ys) - 1, k + n)
            window = ys[lo : hi + 1]
            local = int(np.argmax(window) if player == 1 else np.argmin(window))
            sample = start + lo + local
            if sample - last_hit < n * 2:
                continue

            if not _valid_hit(ball, players, ys, start, sample, player, net_y, cfg):
                continue

            hits.append(Hit(sample=sample, player=player))
            last_hit = sample

        # The ball often first appears at contact (e.g. the serve toss is not
        # detected). Count the segment start as a hit if the ball leaves a
        # player and heads over the net.
        first_hit = min((h.sample for h in hits if start <= h.sample <= end), default=None)
        if np.all(vy[:n] < 0):
            player = 1
        elif np.all(vy[:n] > 0):
            player = 2
        else:
            player = None
        if (
            player is not None
            and (first_hit is None or first_hit - start >= n * 2)
            and _valid_hit(ball, players, ys, start, start, player, net_y, cfg)
        ):
            hits.append(Hit(sample=start, player=player))
    hits.sort(key=lambda h: h.sample)
    return hits


def _valid_hit(
    ball: list[dict | None],
    players: list[list[dict]],
    ys: np.ndarray,
    start: int,
    sample: int,
    player: int,
    net_y: float,
    cfg: EventConfig,
) -> bool:
    """Ball is next to the hitter, then travels back over the net."""
    b = ball[sample]
    box = _player_box(players[sample], player) if sample < len(players) else None
    if b is None or box is None:
        return False
    height = box[3] - box[1]
    margin = max(cfg.hit_box_margin_ratio * height, cfg.hit_box_margin_min_px)
    if _box_distance((b["x"], b["y"]), box) > margin:
        return False

    # Follow the new direction until it reverses; require the ball to reach
    # the net line (or travel far if the ball is lost first).
    n = cfg.min_direction_samples
    direction = -1 if player == 1 else 1
    j = sample - start
    travel_end = j
    while travel_end + 1 < len(ys):
        step = ys[travel_end + 1] - ys[travel_end]
        if step * direction < 0 and travel_end - j >= n:
            break
        travel_end += 1
    end_y = ys[travel_end]
    crossed = (end_y - net_y) * direction > 0
    ran_out = travel_end == len(ys) - 1 and abs(end_y - ys[j]) >= cfg.min_hit_travel_px
    return bool(crossed or ran_out)


def detect_bounces(
    ball: list[dict | None],
    hits: list[Hit],
    mapper: CourtMapper,
    fps_effective: float,
    cfg: EventConfig,
) -> list[Bounce]:
    """At most one bounce after each hit, before the next hit."""
    bounces: list[Bounce] = []
    exclusion = max(1, int(round(cfg.bounce_hit_exclusion_s * fps_effective)))
    segments = _segments(ball)

    def segment_of(sample: int) -> tuple[int, int] | None:
        for s, e in segments:
            if s <= sample <= e:
                return s, e
        return None

    for idx, hit in enumerate(hits):
        seg = segment_of(hit.sample)
        if seg is None:
            continue
        next_hit = hits[idx + 1].sample if idx + 1 < len(hits) else None
        lo = hit.sample + exclusion
        hi = seg[1] if next_hit is None else min(seg[1], next_hit - exclusion)
        if hi - lo < 3:
            continue

        s0, s1 = seg
        ys = np.array([ball[i]["y"] for i in range(s0, s1 + 1)], dtype=float)
        ys = _rolling_mean(ys, 3)
        vy = np.gradient(ys) * fps_effective
        ay = np.gradient(_rolling_mean(vy, 3)) * fps_effective

        candidates = range(lo - s0, hi - s0 + 1)
        best = min(candidates, key=lambda k: ay[k])
        if -ay[best] < cfg.min_bounce_accel:
            continue
        sample = s0 + best
        b = ball[sample]
        court_xy = mapper.to_court((b["x"], b["y"]))
        # A ball that "lands" on the hitter's own half is a mis-detection.
        hitter_side = "near" if hit.player == 1 else "far"
        if court_side(court_xy[1]) == hitter_side:
            continue
        bounces.append(
            Bounce(sample=sample, image_xy=(b["x"], b["y"]), court_xy=court_xy)
        )
    return bounces


def _shot_type(
    is_first: bool,
    player: int,
    ball_xy: tuple[float, float],
    box: list[float] | None,
) -> str:
    if is_first:
        return "serve"
    if box is None:
        return "groundstroke"
    center_x = (box[0] + box[2]) / 2.0
    ball_right_on_screen = ball_xy[0] >= center_x
    # Assumes right-handed players. Near player faces away from the camera
    # (their right = screen right); far player faces the camera (their
    # right = screen left).
    if player == 1:
        forehand = ball_right_on_screen
    else:
        forehand = not ball_right_on_screen
    return "forehand" if forehand else "backhand"


def build_points(
    ball: list[dict | None],
    players: list[list[dict]],
    sample_times_s: list[float],
    hits: list[Hit],
    bounces: list[Bounce],
    mapper: CourtMapper,
    video_duration_s: float,
    cfg: EventConfig,
) -> list[dict]:
    if not hits:
        return []

    # Group hits into points: split on long ball absences.
    groups: list[list[Hit]] = [[hits[0]]]
    for prev, cur in zip(hits, hits[1:]):
        missing = sum(
            1 for i in range(prev.sample + 1, cur.sample) if ball[i] is None
        )
        dt_missing = missing * (
            (sample_times_s[1] - sample_times_s[0]) if len(sample_times_s) > 1 else 0.033
        )
        if dt_missing > cfg.point_gap_s:
            groups.append([cur])
        else:
            groups[-1].append(cur)

    bounce_after: dict[int, Bounce] = {}
    for b in bounces:
        prior = [h for h in hits if h.sample < b.sample]
        if prior:
            bounce_after.setdefault(prior[-1].sample, b)

    points = []
    for point_id, group in enumerate(groups, start=1):
        started_in_video = sample_times_s[group[0].sample] >= cfg.serve_min_start_s
        shots = []
        for shot_index, hit in enumerate(group, start=1):
            box = _player_box(players[hit.sample], hit.player)
            ball_xy = (ball[hit.sample]["x"], ball[hit.sample]["y"])
            hitter_court = None
            if box is not None:
                hitter_court = mapper.to_court(((box[0] + box[2]) / 2.0, box[3]))

            landing = bounce_after.get(hit.sample)
            landing_x = landing_y = None
            landing_court = None
            result = "in_play"
            speed_kmh = None
            if landing is not None:
                landing_court = landing.court_xy
                rx, ry = to_receiver_coordinates(*landing_court)
                landing_x, landing_y = round(rx, 3), round(ry, 3)
                if not is_in_singles(*landing_court, margin=cfg.out_margin_m):
                    result = "out"
                if hitter_court is not None:
                    dist = math.dist(hitter_court, landing_court)
                    dt = sample_times_s[landing.sample] - sample_times_s[hit.sample]
                    if dt > 0:
                        speed_kmh = round(dist / dt * 3.6, 1)

            shots.append(
                {
                    "shot_id": shot_index,
                    "hitter": PLAYER_KEYS[hit.player],
                    "shot_type": _shot_type(
                        shot_index == 1 and started_in_video, hit.player, ball_xy, box
                    ),
                    "landing_x": landing_x,
                    "landing_y": landing_y,
                    "result": result,
                    "time_s": round(sample_times_s[hit.sample], 3),
                    "hitter_court_xy": (
                        [round(v, 2) for v in hitter_court] if hitter_court else None
                    ),
                    "landing_court_xy": (
                        [round(v, 2) for v in landing_court] if landing_court else None
                    ),
                    "landing_time_s": (
                        round(sample_times_s[landing.sample], 3) if landing else None
                    ),
                    "speed_kmh": speed_kmh,
                }
            )

        # Rally ends at the first ball that lands out.
        for i, shot in enumerate(shots):
            if shot["result"] == "out":
                shots = shots[: i + 1]
                break

        first_sample = group[0].sample
        last_seen = max(
            (i for i in range(group[-1].sample, len(ball)) if ball[i] is not None),
            default=group[-1].sample,
        )
        # Stop at the next point's first hit.
        if point_id < len(groups):
            next_first = groups[point_id][0].sample
            last_seen = min(
                last_seen,
                max(
                    (i for i in range(group[-1].sample, next_first) if ball[i] is not None),
                    default=group[-1].sample,
                ),
            )

        start_s = sample_times_s[first_sample]
        end_s = sample_times_s[last_seen]
        last = shots[-1]
        cut_off = video_duration_s - end_s <= cfg.video_end_margin_s

        if last["result"] == "out":
            winner = "opponent" if last["hitter"] == "player_1" else "player_1"
            reason = "out"
        elif cut_off:
            winner = None
            reason = "video_ended"
        elif last["landing_x"] is not None:
            winner = last["hitter"]
            reason = "unreturned"
        else:
            winner = None
            reason = "unclear"

        outcome = "unknown"
        if winner == "player_1":
            outcome = "won"
        elif winner == "opponent":
            outcome = "lost"

        points.append(
            {
                "point_id": point_id,
                "outcome": outcome,
                "outcome_source": "auto",
                "outcome_reason": reason,
                "rally_length": len(shots),
                "start_s": round(start_s, 3),
                "end_s": round(end_s, 3),
                "server": shots[0]["hitter"] if started_in_video else None,
                "started_in_video": started_in_video,
                "shots": shots,
            }
        )
    return points


def detect_events(
    ball: list[dict | None],
    players: list[list[dict]],
    sample_times_s: list[float],
    mapper: CourtMapper,
    video_duration_s: float,
    cfg: EventConfig | None = None,
) -> EventResult:
    cfg = cfg or EventConfig()
    if len(sample_times_s) > 1:
        fps_effective = 1.0 / (sample_times_s[1] - sample_times_s[0])
    else:
        fps_effective = 30.0
    hits = detect_hits(ball, players, mapper, cfg)
    bounces = detect_bounces(ball, hits, mapper, fps_effective, cfg)
    points = build_points(
        ball, players, sample_times_s, hits, bounces, mapper, video_duration_s, cfg
    )
    return EventResult(hits=hits, bounces=bounces, points=points)
