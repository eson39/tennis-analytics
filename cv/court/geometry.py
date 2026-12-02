"""
Real-world court geometry and image <-> court mapping.

Court space is in meters, viewed from above with the camera at the bottom:

    x: 0 = left doubles sideline (camera view), 10.97 = right doubles sideline
    y: 0 = far baseline, 23.77 = near baseline, net at 11.885

The 14 keypoint indices follow the ResNet50 keypoint model
(abdullahtarek/tennis_analysis):

    0 ─────── 4 ───────────── 6 ─────── 1    far baseline
              8 ──── 12 ───── 9              far service line
              │       │       │
              10 ─── 13 ───── 11             near service line
    2 ─────── 5 ───────────── 7 ─────── 3    near baseline
"""

from __future__ import annotations

import numpy as np
import cv2

COURT_LENGTH = 23.77
DOUBLES_WIDTH = 10.97
SINGLES_WIDTH = 8.23
ALLEY = (DOUBLES_WIDTH - SINGLES_WIDTH) / 2.0  # 1.37
NET_Y = COURT_LENGTH / 2.0  # 11.885
SERVICE_LINE_FROM_NET = 6.40
FAR_SERVICE_Y = NET_Y - SERVICE_LINE_FROM_NET  # 5.485
NEAR_SERVICE_Y = NET_Y + SERVICE_LINE_FROM_NET  # 18.285
CENTER_X = DOUBLES_WIDTH / 2.0
SINGLES_LEFT = ALLEY
SINGLES_RIGHT = DOUBLES_WIDTH - ALLEY

COURT_KEYPOINTS_M: list[tuple[float, float]] = [
    (0.0, 0.0),  # 0 far-left doubles corner
    (DOUBLES_WIDTH, 0.0),  # 1 far-right doubles corner
    (0.0, COURT_LENGTH),  # 2 near-left doubles corner
    (DOUBLES_WIDTH, COURT_LENGTH),  # 3 near-right doubles corner
    (SINGLES_LEFT, 0.0),  # 4 far-left singles corner
    (SINGLES_LEFT, COURT_LENGTH),  # 5 near-left singles corner
    (SINGLES_RIGHT, 0.0),  # 6 far-right singles corner
    (SINGLES_RIGHT, COURT_LENGTH),  # 7 near-right singles corner
    (SINGLES_LEFT, FAR_SERVICE_Y),  # 8 far service line, left
    (SINGLES_RIGHT, FAR_SERVICE_Y),  # 9 far service line, right
    (SINGLES_LEFT, NEAR_SERVICE_Y),  # 10 near service line, left
    (SINGLES_RIGHT, NEAR_SERVICE_Y),  # 11 near service line, right
    (CENTER_X, FAR_SERVICE_Y),  # 12 far center service T
    (CENTER_X, NEAR_SERVICE_Y),  # 13 near center service T
]


class CourtMapper:
    """Projects image points onto the court plane with a homography."""

    def __init__(self, image_keypoints: list[list[float]]) -> None:
        if len(image_keypoints) != len(COURT_KEYPOINTS_M):
            raise ValueError(
                f"Expected {len(COURT_KEYPOINTS_M)} keypoints, got {len(image_keypoints)}"
            )
        src = np.asarray(image_keypoints, dtype=np.float32)
        dst = np.asarray(COURT_KEYPOINTS_M, dtype=np.float32)
        homography, inliers = cv2.findHomography(src, dst, cv2.RANSAC, 0.5)
        if homography is None:
            raise ValueError("Could not estimate court homography from keypoints")
        self.homography = homography
        self.inverse = np.linalg.inv(homography)
        self.inlier_count = int(inliers.sum()) if inliers is not None else 0

        projected = self.to_court_many(src)
        self.reprojection_error_m = float(
            np.mean(np.linalg.norm(projected - dst, axis=1))
        )

    def to_court(self, point: tuple[float, float] | list[float]) -> tuple[float, float]:
        result = self.to_court_many(np.asarray([point], dtype=np.float32))[0]
        return float(result[0]), float(result[1])

    def to_court_many(self, points: np.ndarray) -> np.ndarray:
        if len(points) == 0:
            return np.zeros((0, 2), dtype=np.float32)
        pts = np.asarray(points, dtype=np.float32).reshape(-1, 1, 2)
        return cv2.perspectiveTransform(pts, self.homography).reshape(-1, 2)

    def to_image(self, point: tuple[float, float]) -> tuple[float, float]:
        pts = np.asarray([[point]], dtype=np.float32)
        result = cv2.perspectiveTransform(pts, self.inverse).reshape(2)
        return float(result[0]), float(result[1])


def court_side(y_m: float) -> str:
    """'near' or 'far' half of the court for a court-space y."""
    return "near" if y_m >= NET_Y else "far"


def is_in_singles(x_m: float, y_m: float, margin: float = 0.0) -> bool:
    return (
        SINGLES_LEFT - margin <= x_m <= SINGLES_RIGHT + margin
        and -margin <= y_m <= COURT_LENGTH + margin
    )


def to_receiver_coordinates(x_m: float, y_m: float) -> tuple[float, float]:
    """
    Convert a landing spot to the receiver-relative system used by
    data/sample_points.json:

        x: 0.0 = receiver's left sideline, 1.0 = receiver's right sideline
        y: 0.0 = net, 1.0 = receiver's baseline

    The near player faces away from the camera, so their left is camera-left.
    The far player faces the camera, so their left is camera-right.
    Values outside [0, 1] mean the ball landed outside the singles court.
    """
    if y_m >= NET_Y:  # near half, near player receives
        rx = (x_m - SINGLES_LEFT) / SINGLES_WIDTH
        ry = (y_m - NET_Y) / NET_Y
    else:  # far half, far player receives
        rx = (SINGLES_RIGHT - x_m) / SINGLES_WIDTH
        ry = (NET_Y - y_m) / NET_Y
    return rx, ry
