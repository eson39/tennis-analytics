from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Callable

import cv2

from cv.analytics.events import PLAYER_KEYS, detect_events
from cv.analytics.summary import movement_stats
from cv.ball.tracker import BallTracker, BallTrackerConfig, interpolate_ball_positions
from cv.court.detector import CourtLineDetector
from cv.court.geometry import COURT_KEYPOINTS_M, CourtMapper
from cv.players.tracker import PlayerTracker, PlayerTrackerConfig


ProgressCallback = Callable[[str, float, str | None], None]

COORDINATE_SYSTEM = {
    "x": "0.0 is the receiver's left sideline; 1.0 is the receiver's right sideline",
    "y": "0.0 is the net; 1.0 is the receiver's baseline",
    "court_xy": (
        "meters from above; x 0 = left doubles sideline (camera view), "
        "y 0 = far baseline, 23.77 = near baseline"
    ),
}


@dataclass
class PipelineResult:
    court: dict | None
    tracking: dict | None
    status: str
    error: str | None = None
    analysis: dict | None = None


def run_pipeline(
    video_path: Path,
    *,
    court_model_path: Path,
    yolo_model_path: str = "yolov8x.pt",
    ball_model_path: Path | None = None,
    frame_stride: int = 1,
    device: str | None = None,
    on_progress: ProgressCallback | None = None,
) -> PipelineResult:
    """
    Court keypoints → player + ball tracking → court mapping → shots/points.

    Player selection follows Tennis-Analysis-System:
    YOLO persist tracking → choose 2 IDs closest to court keypoints → lock them.
    """

    def progress(status: str, pct: float, message: str | None = None) -> None:
        if on_progress:
            on_progress(status, pct, message)

    progress("processing", 0.02, "Opening video")
    capture = cv2.VideoCapture(str(video_path))
    if not capture.isOpened():
        return PipelineResult(
            court=None,
            tracking=None,
            status="failed",
            error="Could not open video file",
        )

    fps = float(capture.get(cv2.CAP_PROP_FPS) or 30.0)
    frame_count = int(capture.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    width = int(capture.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
    height = int(capture.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)

    progress("processing", 0.05, "Detecting court keypoints")
    court_detector = CourtLineDetector(court_model_path)
    court_source_index = max(frame_count // 2, 0) if frame_count > 0 else 0
    capture.set(cv2.CAP_PROP_POS_FRAMES, court_source_index)
    ok, court_frame = capture.read()
    if not ok:
        capture.set(cv2.CAP_PROP_POS_FRAMES, 0)
        ok, court_frame = capture.read()
        court_source_index = 0
    if not ok:
        capture.release()
        return PipelineResult(
            court=None,
            tracking=None,
            status="failed",
            error="Could not read a frame for court detection",
        )

    try:
        keypoints = court_detector.predict_points(court_frame)
    except Exception as exc:  # noqa: BLE001
        capture.release()
        return PipelineResult(
            court=None,
            tracking=None,
            status="failed",
            error=f"Court keypoint prediction failed: {exc}",
        )

    mapper: CourtMapper | None
    mapping_error: str | None = None
    try:
        mapper = CourtMapper(keypoints)
        if mapper.reprojection_error_m > 0.75:
            mapping_error = (
                f"Court mapping is unreliable (avg error {mapper.reprojection_error_m:.2f} m); "
                "shot landings were skipped"
            )
            mapper = None
    except ValueError as exc:
        mapper = None
        mapping_error = str(exc)

    court_payload = {
        "method": "resnet50_keypoints",
        "num_keypoints": len(keypoints),
        "keypoints": keypoints,
        "court_keypoints_m": [list(p) for p in COURT_KEYPOINTS_M],
        "homography": mapper.homography.tolist() if mapper else None,
        "reprojection_error_m": (
            round(mapper.reprojection_error_m, 4) if mapper else None
        ),
        "frame_index": court_source_index,
        "frame_width": width,
        "frame_height": height,
        "fps": fps,
        "frame_count": frame_count,
    }

    progress("processing", 0.1, "Tracking players and ball")
    tracker = PlayerTracker(
        PlayerTrackerConfig(model_path=yolo_model_path, max_players=2, device=device)
    )
    ball_tracker: BallTracker | None = None
    if ball_model_path is not None and Path(ball_model_path).exists():
        ball_tracker = BallTracker(
            BallTrackerConfig(model_path=str(ball_model_path), device=device)
        )

    # Fresh pass from the start so YOLO persist IDs are consistent.
    capture.set(cv2.CAP_PROP_POS_FRAMES, 0)
    raw_detections: list[dict[int, list[float]]] = []
    raw_balls: list[list[float] | None] = []
    frame_indices: list[int] = []
    frame_index = 0
    processed = 0
    stride = max(frame_stride, 1)

    while True:
        ok, frame = capture.read()
        if not ok:
            break
        if frame_index % stride != 0:
            frame_index += 1
            continue

        raw_detections.append(tracker.detect_frame(frame))
        raw_balls.append(ball_tracker.detect_frame(frame) if ball_tracker else None)
        frame_indices.append(frame_index)
        processed += 1
        if frame_count > 0 and processed % 10 == 0:
            pct = 0.1 + 0.75 * min(1.0, frame_index / max(frame_count, 1))
            progress("processing", pct, f"Tracking players and ball ({frame_index}/{frame_count})")
        frame_index += 1

    capture.release()

    if not raw_detections:
        return PipelineResult(
            court=court_payload,
            tracking=None,
            status="completed",
            error="Court detected, but no frames were available for player tracking",
        )

    # Choose players on the sample closest to the court keypoint frame.
    selection_frame_index = min(
        range(len(frame_indices)),
        key=lambda i: abs(frame_indices[i] - court_source_index),
    )

    progress("analyzing", 0.87, "Selecting two players closest to court")
    chosen_ids, filtered = tracker.choose_and_filter_players(
        keypoints,
        raw_detections,
        selection_frame_index=selection_frame_index,
    )

    if len(chosen_ids) < 1:
        return PipelineResult(
            court=court_payload,
            tracking=None,
            status="completed",
            error="Court detected, but no players could be locked for tracking",
        )

    ball_positions = interpolate_ball_positions(
        raw_balls, max_gap=max(2, 12 // stride)
    )
    times_s = [fi / fps if fps > 0 else 0.0 for fi in frame_indices]

    frames_out = []
    display_players: list[list[dict]] = []
    for sample_i, frame_dict in enumerate(filtered):
        source_frame_index = frame_indices[sample_i]
        timestamp_ms = int(round(times_s[sample_i] * 1000.0))
        players = tracker.to_display_players(frame_dict, chosen_ids)
        if mapper:
            for player in players:
                cx, cy = mapper.to_court(player["foot"])
                player["court_xy"] = [round(cx, 2), round(cy, 2)]
        display_players.append(players)

        ball = ball_positions[sample_i]
        ball_out = None
        if ball is not None:
            ball_out = {
                "xy": [ball["x"], ball["y"]],
                "interpolated": ball["interpolated"],
            }
        frames_out.append(
            {
                "frame_index": source_frame_index,
                "timestamp_ms": timestamp_ms,
                "players": players,
                "ball": ball_out,
            }
        )

    analysis_payload = None
    warnings: list[str] = []
    if mapping_error:
        warnings.append(mapping_error)
    if ball_tracker is None:
        warnings.append("Ball model not found; shots and points were skipped")

    if mapper is not None:
        progress("analyzing", 0.92, "Detecting shots, bounces and points")
        duration_s = (frame_count / fps) if fps > 0 and frame_count > 0 else times_s[-1]
        events = detect_events(
            ball_positions if ball_tracker else [None] * len(frames_out),
            display_players,
            times_s,
            mapper,
            duration_s,
        )

        movement = {}
        for display_id, key in PLAYER_KEYS.items():
            positions = []
            for players in display_players:
                match = next((p for p in players if p["track_id"] == display_id), None)
                positions.append(tuple(match["court_xy"]) if match else None)
            movement[key] = movement_stats(positions, times_s)

        analysis_payload = {
            "analyzed_player": "player_1",
            "player_labels": {
                "player_1": "P1 (near side)",
                "opponent": "P2 (far side)",
            },
            "coordinate_system": COORDINATE_SYSTEM,
            "rally_length_definition": "Number of detected racket contacts, including the serve",
            "events": {
                "hits": [
                    {
                        "time_s": round(times_s[h.sample], 3),
                        "frame_index": frame_indices[h.sample],
                        "hitter": PLAYER_KEYS[h.player],
                    }
                    for h in events.hits
                ],
                "bounces": [
                    {
                        "time_s": round(times_s[b.sample], 3),
                        "frame_index": frame_indices[b.sample],
                        "image_xy": [round(v, 1) for v in b.image_xy],
                        "court_xy": [round(v, 2) for v in b.court_xy],
                    }
                    for b in events.bounces
                ],
            },
            "points": events.points,
            "movement": movement,
        }
        if ball_tracker and not events.hits:
            warnings.append("No shots were detected; is the ball visible in this video?")

    tracking_payload = {
        "fps": fps,
        "frame_width": width,
        "frame_height": height,
        "frame_count": frame_count,
        "frame_stride": stride,
        "chosen_source_track_ids": chosen_ids,
        "has_ball": ball_tracker is not None,
        "frames": frames_out,
    }

    progress("analyzing", 1.0, "Analysis complete")
    if len(chosen_ids) < 2:
        warnings.insert(0, f"Only locked {len(chosen_ids)} player track(s); expected 2")

    return PipelineResult(
        court=court_payload,
        tracking=tracking_payload,
        status="completed",
        error="; ".join(warnings) if warnings else None,
        analysis=analysis_payload,
    )
