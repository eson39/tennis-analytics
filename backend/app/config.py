import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BASE_DIR.parent
STORAGE_DIR = BASE_DIR / "storage"
VIDEOS_DIR = STORAGE_DIR / "videos"
METADATA_DIR = STORAGE_DIR / "metadata"
COURT_DIR = STORAGE_DIR / "court"
TRACKS_DIR = STORAGE_DIR / "tracks"
ANALYSIS_DIR = STORAGE_DIR / "analysis"

ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".mov", ".webm", ".mkv", ".avi"}

COURT_MODEL_PATH = REPO_ROOT / "models" / "keypoints_model.pth"
BALL_MODEL_PATH = REPO_ROOT / "models" / "ball_yolov5_last.pt"
YOLO_MODEL_NAME = "yolov8x.pt"
FRAME_STRIDE = int(os.environ.get("COURTVISION_FRAME_STRIDE", "1"))


def detect_device() -> str:
    """Pick the fastest available torch device (override with COURTVISION_DEVICE)."""
    override = os.environ.get("COURTVISION_DEVICE")
    if override:
        return override
    try:
        import torch

        if torch.cuda.is_available():
            return "cuda"
        if torch.backends.mps.is_available():
            return "mps"
    except Exception:  # noqa: BLE001
        pass
    return "cpu"


def ensure_storage_dirs() -> None:
    VIDEOS_DIR.mkdir(parents=True, exist_ok=True)
    METADATA_DIR.mkdir(parents=True, exist_ok=True)
    COURT_DIR.mkdir(parents=True, exist_ok=True)
    TRACKS_DIR.mkdir(parents=True, exist_ok=True)
    ANALYSIS_DIR.mkdir(parents=True, exist_ok=True)
