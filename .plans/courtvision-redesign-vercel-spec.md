# CourtVision redesign + Vercel hosting — spec

Date: 2026-12-01. Source: interview with Evan; design reference: Johnathan Mo's
(23jmo) projects, chiefly Johnathan-Portfolio (light theme, Figtree, dot grid,
centered editorial type, text tabs with a sliding underline) and opticon (app
shell, hairline cards, glass pills over media, replay scrubber, status chips,
section labels, lucide icons). Polish rules from the jmo-workflow `better-ui`
and `animate` skills; copy reviewed with `ste`.

## Goals

- The deployed site is **just the product**: it opens straight into an analyzed
  match. No pitch, no marketing copy, no recruiter framing.
- Look and behave like a jmo app, light theme.
- Works on Vercel with **no backend**, using one bundled demo match (the 7 s
  ATP clip, chosen by Evan). Uploads appear only when a backend URL is
  configured at build time.

## Hosting

- Vercel hosts the static Vite build of `frontend/` only. The Python backend
  (PyTorch, YOLO, ~260 MB of weights, GPU) cannot run on Vercel.
- **Demo mode** (no `VITE_API_BASE_URL`): the app reads
  `public/demo/{match,court,tracking,analysis}.json` and `public/demo/match.mp4`.
  A script (`scripts/export_demo.py`) exports these from a processed match.
- **Backend mode** (`VITE_API_BASE_URL` set): match list, upload, reprocess,
  delete and server-saved point edits, as today. Backend CORS origins become
  configurable (`COURTVISION_CORS_ORIGINS`).
- Upload UI is **hidden entirely** in demo mode.
- Point-result edits in demo mode apply **locally**, persist in
  `localStorage`, and are labelled as local.

## Visual language (light, portfolio-derived)

| Token | Value |
| --- | --- |
| Background | `#fafafa` with dot grid `radial-gradient(circle, rgb(0 0 0 / 0.1) 1px, transparent 1px)` at `20px` |
| Foreground | `#1a1a1a`; secondary `#6b7280`; tertiary `#9ca3af` |
| Hairline | `#e5e7eb` (`border-border`), `/60` for inner dividers |
| Card | `bg-white/70 backdrop-blur-[2px] border border-border rounded-xl`; shadow only on hover (better-ui ring recipe) |
| Accent | cyan `oklch(0.715 0.143 211)`; text-safe cyan `cyan-700` |
| P1 / P2 / ball | cyan-500 / amber-500 / lime-400 (`#a3e635`) |
| Status chips | tinted `/10` fill, `-700` text, `/20` inset ring, `rounded-full text-[11px]` |
| Fonts | Figtree (UI), Fira Mono (timecodes, kbd hints) |
| Section label | `text-xs font-semibold uppercase tracking-widest text-tertiary` |
| Icons | lucide-react, `size-3.5` toolbar, `size-4` default, stroke tracks text weight |
| Radii | cards `rounded-xl` (12), controls `rounded-md` (6), chips `rounded-full`; concentric where nested |

Rules: grayscale first, color only means state or a player; hairlines, not
boxes; small type with clear hierarchy; media on black with glass pills; quiet
centered empty/loading states; no `transition-all`.

## Layout

- **Top bar** (sticky, hairline bottom, translucent white + blur):
  - left: wordmark "CourtVision"
  - centre: match switcher dropdown (lists the demo match only in demo mode)
  - right: "Upload" (backend mode only) and a GitHub icon link
- **Main, video-first** (`max-w-[1280px]`, centred):
  - row 1: video (left, ~2/3) + right rail
    - right rail: court view card with "Live / P1 / P2" text tabs, then the
      current-shot card
  - row 2: custom scrubber spanning the video width
  - row 3: stat strip (6 tiles)
  - row 4: two player panels
  - row 5: points table
- **Mobile:** single column; video plus scrubber sticky at the top while
  everything below scrolls.

## Video + scrubber (replaces native controls)

- Black well, `rounded-xl`, 1px outline `black/10`.
- Glass pills (`bg-black/55 backdrop-blur-sm text-white text-[11px]`):
  - top-left: "Point 1 · Shot 3/5"
  - top-right: timecode
- Overlay toggles (Court, Players, Feet, Ball) live in a compact pill group in
  the scrubber row.
- Scrubber:
  - Controls: play/pause (cross-fade icon swap per better-ui), frame back and
    forward, speed 0.25/0.5/1×, timecode in Fira Mono.
  - Track: shot ticks coloured by hitter, bounce ticks lime, point ranges as a
    faint band. Hovering a tick shows a tooltip; clicking it seeks.
  - Keyboard (`<kbd>` hints):
    - Space: play/pause
    - ←/→: one frame
    - Shift+←/→: previous/next shot
    - 1/2/3: speed

## Reacting to playback

- **Current-shot card:**
  - Shows the hitter, shot type, speed and landing result (in/out, "landed deep
    cross").
  - Swaps with a spring cross-fade (`bounce: 0`, initial disabled).
  - Between shots it shows "Ball in flight" or "Between points".
- The points table highlights the active row; the shot chips before the
  playhead turn solid and the later ones stay muted.
- Stat tiles show match totals. The "Shots" tile also shows "3 of 5 so far" as
  play advances.
- The court view (live) animates the players, a trail and bounces, and pulses
  the latest bounce once.

## Data view details

- **Stat tiles:**
  - points, P1 record, average rally, shots, fastest shot, ground covered
  - large tabular number with a small label underneath
- **Player panels:**
  - shots/movement stats as a hairline-divided list
  - landing heatmap (3×3)
  - shot-type chips
- **Points table:**
  - columns: #, start (mono, seeks), rally, shot chips, result
  - The result is a compact segmented control Won/Lost/?, with the reason in
    tertiary text and "Edited locally" in demo mode.

## Motion

- `motion` library, wrapped in `<MotionConfig reducedMotion="user">`.
- First load:
  - staggered entrance of the main blocks: 100 ms apart, opacity + 4px blur +
    12px y, 300 ms ease-out
  - under reduced motion, opacity only
- High-frequency interactions (tabs, toggles, row hover) have no movement:
  ≤150 ms colour/opacity only.
- Press: scale 0.96, 150 ms ease-out, never when disabled.
- Tab underline uses `layoutId` with spring `{ duration: 0.3, bounce: 0 }`.

## Tooling

- Agentation toolbar in dev only (visual feedback), per jmo's `agentation`
  skill, if it supports Vite. Otherwise note it and skip.
- Codex second-opinion review of the redesign diff if the Codex CLI is installed
  and signed in. Otherwise note it and skip.

## Out of scope

- Hosting the Python backend. Players changing ends. Dark theme.

## Done when

- `vercel` production URL serves the demo with video, overlays, scrubber,
  court view, stats and points working, with no backend.
- `npm run build` + `oxlint` clean; analytics tests pass; better-ui
  "Before you finish" table has no hits.
- Mobile (375 px) and desktop (1440 px) checked in the browser.
