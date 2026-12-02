"""
Export a processed match as the static demo the Vercel build ships with.

    backend/.venv/bin/python scripts/export_demo.py <match_id>

Writes frontend/public/demo/{match,court,tracking,analysis,summary}.json and
match.<ext> (the original video).
"""

from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO_ROOT))
sys.path.insert(0, str(REPO_ROOT / "backend"))

from cv.analytics.summary import summarize  # noqa: E402
from app.storage import (  # noqa: E402
    get_analysis,
    get_court,
    get_match,
    get_tracking,
    get_video_file,
)

OUT = REPO_ROOT / "frontend" / "public" / "demo"


def compact(value):
    """Round floats so the bundled JSON stays small."""
    if isinstance(value, float):
        return round(value, 2)
    if isinstance(value, list):
        return [compact(v) for v in value]
    if isinstance(value, dict):
        return {k: compact(v) for k, v in value.items()}
    return value


def main(match_id: str) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    match = get_match(match_id)
    video = get_video_file(match_id)
    video_name = f"match{video.suffix.lower()}"
    shutil.copyfile(video, OUT / video_name)

    meta = json.loads(match.model_dump_json())
    meta["video_url"] = f"/demo/{video_name}"
    analysis = get_analysis(match_id)
    payloads = {
        "match": meta,
        "court": get_court(match_id),
        "tracking": get_tracking(match_id),
        "analysis": analysis,
        "summary": summarize(analysis),
    }
    for name, data in payloads.items():
        path = OUT / f"{name}.json"
        path.write_text(json.dumps(compact(data), separators=(",", ":")), encoding="utf-8")
        print(f"{path.relative_to(REPO_ROOT)}  {path.stat().st_size / 1024:.0f} KB")
    print(f"{(OUT / video_name).relative_to(REPO_ROOT)}  {(OUT / video_name).stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        print(__doc__)
        raise SystemExit(1)
    main(sys.argv[1])
