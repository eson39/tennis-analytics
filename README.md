# CourtVision

Full-stack tennis match analytics from single-camera footage. Upload a match
video; CourtVision finds the court, tracks both players and the ball, detects
shots, bounces and points, and shows the stats, a live top-down court and
heatmaps next to the video.

## What it does

1. **Court:** ResNet50 finds 14 court keypoints. A homography maps video pixels
   to real court meters.
2. **Players:** YOLOv8x tracks people and locks the 2 closest to the court
   (same strategy as [Tennis-Analysis-System](https://github.com/ameynarwadkar/Tennis-Analysis-System)).
   P1 is the near-side player and P2 is the far-side player.
3. **Ball:** a fine-tuned YOLO ball detector (from [abdullahtarek/tennis_analysis](https://github.com/abdullahtarek/tennis_analysis)),
   with outlier filtering and gap interpolation.
4. **Events:** `cv/analytics/events.py`
   - **Hit:** the ball reverses its on-screen direction next to a player and
     then crosses the net.
   - **Bounce:** the sharpest drop in the ball's vertical screen velocity
     between two hits. Its position is mapped onto the court to get the landing
     spot and in/out.
   - **Points:** split when the ball disappears for over 1.6 s.
   - **Point result:** guessed from the last shot (out, or not returned).
     Points cut off by the end of the video are marked `unknown`.
5. **Stats:** `cv/analytics/summary.py` reuses `dashboard/calculations.py`. It
   reports:
   - points won and lost
   - rally length
   - shot counts, types and speeds
   - in %
   - landing heatmaps in the same 3×3 regions as `plot_heatmap`
   - distance covered, movement speed and position heatmaps

Points use the same shape as `data/sample_points.json`. Landing `x`/`y` are
receiver-relative: 0 is the receiver's left sideline or the net, and 1 is
their right sideline or their baseline.

### Web app

- The video overlay shows court keypoints, player boxes, foot markers and the
  ball with its trail.
- **Live court view:** players with movement trails, plus bounces as they
  happen. It switches to a position heatmap for either player.
- **Match stats:** match totals, then a card for each player with a landing
  heatmap.
- **Points table:** click a time or shot to jump the video there, and fix any
  point result the detector got wrong (saved with `PATCH /matches/{id}/points/{point_id}`).

### Known limits

- It is built for broadcast-style footage from behind a baseline. Side-on or
  phone-at-the-net angles will not map well.
- Court keypoints come from one frame, so the camera must not move.
- Players are labelled by side (near/far). If they switch ends, P1/P2 switch too.
- Forehand/backhand assumes right-handed players.
- Shot speed is the average from contact to bounce, so it is lower than radar
  serve speeds.

## Setup

Python 3.10+ is required (`str | None` syntax). With [uv](https://docs.astral.sh/uv/)
you can use any system Python.

### Model weights

```bash
pip install gdown
gdown 1QrTOF1ToQ4plsSZbkBs3zOLkVt3MBlta -O models/keypoints_model.pth
gdown 1UZwiG1jkWgce9lNhxJ2L0NVjX1vGM05U -O models/ball_yolov5_last.pt
```

YOLOv8x weights download automatically on first run. Without the ball model,
the app still tracks the court and players but skips shots and points.

### Backend

```bash
cd backend
python3.11 -m venv .venv          # or: uv venv --python 3.11 .venv
source .venv/bin/activate
pip install -r requirements.txt   # or: uv pip install -r requirements.txt
uvicorn app.main:app --reload --reload-dir app --reload-dir ../cv --reload-dir ../workers --port 8000
```

Processing uses CUDA or Apple Silicon (MPS) automatically when available. You
can override this with these environment variables:

- `COURTVISION_DEVICE` (`cpu`, `mps` or `cuda`)
- `COURTVISION_FRAME_STRIDE` (for example `2` analyses every other frame, which
  is faster)

### Frontend

```bash
cd frontend
npm install
npm run dev
```

`npm run dev` alone starts demo mode. To use your local backend, run
`VITE_BACKEND=1 npm run dev`. If the backend runs on a port other than 8000,
add `COURTVISION_API=http://127.0.0.1:<port>`.

### Demo mode and Vercel

Without a backend URL the frontend runs in **demo mode**:

- It loads one pre-analyzed match from `frontend/public/demo/`.
- Uploads are hidden.
- Point-result edits are saved in the browser only.

The Vercel site is this static build. The Python backend (PyTorch, YOLO, GPU)
does not run on Vercel.

- Refresh the demo from any processed match:
  `backend/.venv/bin/python scripts/export_demo.py <match_id>`
- Deploy: a Vercel project with root directory `frontend` (see `frontend/vercel.json`).
- Use a hosted backend: set `VITE_API_BASE_URL=https://your-backend` on the
  Vercel project, and `COURTVISION_CORS_ORIGINS=https://your-site.vercel.app`
  on the backend.
- Local dev against a local backend: `VITE_BACKEND=1 COURTVISION_API=http://127.0.0.1:8000 npm run dev`

The dev server shows the Agentation feedback toolbar. Production builds do not
include it.

### Terminal dashboard

```bash
cd dashboard
python app.py           # summary of data/sample_points.json
python calculations.py  # plus matplotlib heatmaps (needs matplotlib)
```

### Tests

```bash
backend/.venv/bin/python -m pytest tests
```

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/matches` | Upload a video (multipart `file`); processing starts in the background |
| `GET` | `/matches`, `/matches/{id}`, `/matches/{id}/status` | Match list, details, progress |
| `GET` | `/matches/{id}/video` | Stream the original video |
| `GET` | `/matches/{id}/court` | Keypoints and homography |
| `GET` | `/matches/{id}/tracking` | Per-frame players (pixels and court meters) and ball |
| `GET` | `/matches/{id}/analysis` | Hits, bounces, points, movement and computed summary |
| `PATCH` | `/matches/{id}/points/{point_id}` | `{"outcome": "won" \| "lost" \| "unknown"}` |
| `POST` | `/matches/{id}/process` | Reprocess (this discards manual point results) |
| `DELETE` | `/matches/{id}` | Remove a match and its files |

## Verify

1. Upload a tennis clip (the 7 s sample from abdullahtarek/tennis_analysis works well).
2. Wait for `completed`.
3. Play the video and check that:
   - the yellow ball marker follows the ball
   - the court view shows both players and the bounces
4. Scroll to **Match stats**. Click a shot chip to jump to it, and change a
   point's result to see the totals update.
