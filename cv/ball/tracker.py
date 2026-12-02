from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from ultralytics import YOLO


@dataclass
class BallTrackerConfig:
    model_path: str = "models/ball_yolov5_last.pt"
    confidence: float = 0.15
    device: str | None = None
    # Fill gaps of at most this many samples by linear interpolation.
    max_interpolation_gap: int = 12
    # Detections that jump more than this many pixels per sample from the
    # previous accepted detection are treated as false positives.
    max_jump_px: float = 260.0


class BallTracker:
    """Fine-tuned YOLO tennis-ball detector (one ball per frame)."""

    def __init__(self, config: BallTrackerConfig | None = None) -> None:
        self.config = config or BallTrackerConfig()
        self.model = YOLO(self.config.model_path)

    def detect_frame(self, frame: np.ndarray) -> list[float] | None:
        """Return [x1, y1, x2, y2, conf] for the most confident ball, or None."""
        kwargs = {"conf": self.config.confidence, "verbose": False}
        if self.config.device:
            kwargs["device"] = self.config.device
        results = self.model.predict(frame, **kwargs)[0]
        if results.boxes is None or len(results.boxes) == 0:
            return None
        confs = results.boxes.conf.tolist()
        best = int(np.argmax(confs))
        x1, y1, x2, y2 = (float(v) for v in results.boxes.xyxy[best].tolist())
        return [x1, y1, x2, y2, float(confs[best])]


def _center(box: list[float]) -> tuple[float, float]:
    return ((box[0] + box[2]) / 2.0, (box[1] + box[3]) / 2.0)


def interpolate_ball_positions(
    detections: list[list[float] | None],
    *,
    max_gap: int = 12,
    max_jump_px: float = 260.0,
) -> list[dict | None]:
    """
    Clean raw per-sample detections into ball centers.

    1. Drop isolated detections that jump implausibly far from their neighbours.
    2. Linearly interpolate short gaps; long gaps stay empty (ball out of view,
       between points, etc.).

    Returns per sample: {"x", "y", "conf", "interpolated"} or None.
    """
    n = len(detections)
    centers: list[tuple[float, float] | None] = [
        _center(d) if d is not None else None for d in detections
    ]
    confs = [d[4] if d is not None else 0.0 for d in detections]

    # Outlier rejection: a detection must be close to at least one detected
    # neighbour within a short window (unless it is truly isolated).
    cleaned: list[tuple[float, float] | None] = list(centers)
    for i, c in enumerate(centers):
        if c is None:
            continue
        neighbours = []
        for j in range(max(0, i - 3), min(n, i + 4)):
            if j != i and centers[j] is not None:
                neighbours.append((abs(j - i), centers[j]))
        if not neighbours:
            continue
        ok = any(
            np.hypot(c[0] - nc[0], c[1] - nc[1]) <= max_jump_px * dist
            for dist, nc in neighbours
        )
        if not ok:
            cleaned[i] = None

    out: list[dict | None] = [None] * n
    known = [i for i, c in enumerate(cleaned) if c is not None]
    for i in known:
        c = cleaned[i]
        out[i] = {"x": c[0], "y": c[1], "conf": round(confs[i], 3), "interpolated": False}

    for a, b in zip(known, known[1:]):
        gap = b - a - 1
        if gap <= 0 or gap > max_gap:
            continue
        ca, cb = cleaned[a], cleaned[b]
        for k in range(1, gap + 1):
            t = k / (gap + 1)
            out[a + k] = {
                "x": ca[0] + (cb[0] - ca[0]) * t,
                "y": ca[1] + (cb[1] - ca[1]) * t,
                "conf": 0.0,
                "interpolated": True,
            }

    for item in out:
        if item is not None:
            item["x"] = round(item["x"], 2)
            item["y"] = round(item["y"], 2)
    return out
