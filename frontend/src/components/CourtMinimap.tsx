import type { Analysis, PlayerKey, TrackingData } from '../services/api'
import { findFrameAtTime } from '../lib/trackingSync'
import {
  BALL_COLOR,
  COURT,
  PLAYER_COLORS,
  PLAYER_SHORT,
  SINGLES_LEFT,
  SINGLES_RIGHT,
} from '../lib/court'

interface CourtMinimapProps {
  tracking: TrackingData | null
  analysis: Analysis | null
  currentTime: number
  heatmapFor: PlayerKey | null
}

// View box in meters: the court plus room behind the baselines (players often
// stand 3-5 m deep) and outside the doubles sidelines. Matches the position
// heatmap range in cv/analytics/summary.py.
const VIEW = { x: -3, y: -5.5, w: COURT.doublesWidth + 6, h: COURT.length + 11 }

function clampToView([x, y]: [number, number]): [number, number] {
  const pad = 0.5
  return [
    Math.min(Math.max(x, VIEW.x + pad), VIEW.x + VIEW.w - pad),
    Math.min(Math.max(y, VIEW.y + pad), VIEW.y + VIEW.h - pad),
  ]
}
const LINE = 0.09

const TRAIL_S = 1.5

export function CourtMinimap({ tracking, analysis, currentTime, heatmapFor }: CourtMinimapProps) {
  const frame = findFrameAtTime(tracking, currentTime)
  const players = frame?.players ?? []

  const bounces = (analysis?.events.bounces ?? []).filter(
    (b) => b.time_s <= currentTime && currentTime - b.time_s <= 6,
  )
  const latestBounce = bounces.length > 0 ? bounces[bounces.length - 1] : null

  const trails: Record<number, [number, number][]> = {}
  if (tracking && !heatmapFor) {
    const fromMs = (currentTime - TRAIL_S) * 1000
    const toMs = currentTime * 1000
    for (const f of tracking.frames) {
      if (f.timestamp_ms < fromMs || f.timestamp_ms > toMs) continue
      for (const p of f.players) {
        if (!p.court_xy) continue
        ;(trails[p.track_id] ??= []).push(p.court_xy)
      }
    }
  }

  const grid = heatmapFor ? analysis?.movement[heatmapFor]?.position_grid : null
  const gridMax = grid ? Math.max(1, ...grid.cells.flat()) : 1

  return (
    <svg
      viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}
      className="h-full w-full"
      role="img"
      aria-label="Top-down court view"
    >
      <rect x={VIEW.x} y={VIEW.y} width={VIEW.w} height={VIEW.h} fill="#1e4f7a" />
      <rect x={0} y={0} width={COURT.doublesWidth} height={COURT.length} fill="#2b6cb0" />

      {grid
        ? grid.cells.map((row, r) =>
            row.map((value, c) => {
              if (value <= 0) return null
              const cw = (grid.x_range[1] - grid.x_range[0]) / row.length
              const ch = (grid.y_range[1] - grid.y_range[0]) / grid.cells.length
              return (
                <rect
                  key={`${r}-${c}`}
                  x={grid.x_range[0] + c * cw}
                  y={grid.y_range[0] + r * ch}
                  width={cw}
                  height={ch}
                  fill={PLAYER_COLORS[heatmapFor!]}
                  opacity={0.15 + 0.7 * (value / gridMax)}
                />
              )
            }),
          )
        : null}

      <g stroke="#fff" strokeWidth={LINE} fill="none">
        <rect x={0} y={0} width={COURT.doublesWidth} height={COURT.length} />
        <line x1={SINGLES_LEFT} y1={0} x2={SINGLES_LEFT} y2={COURT.length} />
        <line x1={SINGLES_RIGHT} y1={0} x2={SINGLES_RIGHT} y2={COURT.length} />
        <line x1={SINGLES_LEFT} y1={COURT.farServiceY} x2={SINGLES_RIGHT} y2={COURT.farServiceY} />
        <line x1={SINGLES_LEFT} y1={COURT.nearServiceY} x2={SINGLES_RIGHT} y2={COURT.nearServiceY} />
        <line x1={COURT.centerX} y1={COURT.farServiceY} x2={COURT.centerX} y2={COURT.nearServiceY} />
        <line x1={COURT.centerX} y1={0} x2={COURT.centerX} y2={0.3} />
        <line x1={COURT.centerX} y1={COURT.length - 0.3} x2={COURT.centerX} y2={COURT.length} />
      </g>
      <line
        x1={-0.9}
        y1={COURT.netY}
        x2={COURT.doublesWidth + 0.9}
        y2={COURT.netY}
        stroke="#e2e8f0"
        strokeWidth={0.18}
        strokeDasharray="0.25 0.12"
      />

      {!heatmapFor
        ? bounces.map((b) => {
            const isLatest = b === latestBounce
            return (
              <g key={b.frame_index}>
                {/* Remounts per bounce, so the ring plays once when it lands. */}
                {isLatest ? (
                  <circle
                    className="bounce-ring"
                    cx={b.court_xy[0]}
                    cy={b.court_xy[1]}
                    r={0.32}
                    fill="none"
                    stroke={BALL_COLOR}
                    strokeWidth={0.12}
                  />
                ) : null}
                <circle
                  cx={b.court_xy[0]}
                  cy={b.court_xy[1]}
                  r={isLatest ? 0.32 : 0.2}
                  fill={isLatest ? BALL_COLOR : '#ecfccb'}
                  stroke="#1a1a1a"
                  strokeWidth={0.05}
                  opacity={isLatest ? 1 : 0.7}
                />
              </g>
            )
          })
        : null}

      {!heatmapFor
        ? Object.entries(trails).map(([id, pts]) => {
            const key: PlayerKey = Number(id) === 1 ? 'player_1' : 'opponent'
            return (
              <polyline
                key={id}
                points={pts.map((p) => p.join(',')).join(' ')}
                fill="none"
                stroke={PLAYER_COLORS[key]}
                strokeWidth={0.12}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.6}
              />
            )
          })
        : null}

      {!heatmapFor
        ? players.map((p) => {
            if (!p.court_xy) return null
            const key: PlayerKey = p.track_id === 1 ? 'player_1' : 'opponent'
            const [x, y] = clampToView(p.court_xy)
            return (
              <g key={p.track_id}>
                <circle cx={x} cy={y} r={0.45} fill={PLAYER_COLORS[key]} stroke="#fff" strokeWidth={0.1} />
                <text
                  x={x}
                  y={y + 0.2}
                  textAnchor="middle"
                  fontSize={0.55}
                  fontWeight={600}
                  fill="#fff"
                >
                  {PLAYER_SHORT[key].slice(1)}
                </text>
              </g>
            )
          })
        : null}
    </svg>
  )
}
