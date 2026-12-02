// Court dimensions in meters, matching cv/court/geometry.py.
// x: 0 = left doubles sideline (camera view); y: 0 = far baseline.
export const COURT = {
  length: 23.77,
  doublesWidth: 10.97,
  alley: 1.37,
  netY: 23.77 / 2,
  farServiceY: 23.77 / 2 - 6.4,
  nearServiceY: 23.77 / 2 + 6.4,
  centerX: 10.97 / 2,
} as const

export const SINGLES_LEFT = COURT.alley
export const SINGLES_RIGHT = COURT.doublesWidth - COURT.alley

// Canvas and SVG need literal colors; these match --color-p1 / --color-p2
// (Tailwind teal-500 / pink-500) in index.css.
export const PLAYER_COLORS = {
  player_1: '#14b8a6',
  opponent: '#ec4899',
} as const

export const BALL_COLOR = '#fde047'

export const PLAYER_SHORT = {
  player_1: 'P1',
  opponent: 'P2',
} as const

export function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds - m * 60
  return `${m}:${s.toFixed(1).padStart(4, '0')}`
}
