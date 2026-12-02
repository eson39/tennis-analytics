import type { Analysis, Point, Shot } from '../services/api'

export interface TimelineShot extends Shot {
  point: Point
  /** 1-based index of the shot within its point. */
  index: number
}

export function flattenShots(analysis: Analysis | null): TimelineShot[] {
  if (!analysis) return []
  return analysis.points.flatMap((point) =>
    point.shots.map((shot, i) => ({ ...shot, point, index: i + 1 })),
  )
}

/** Point whose rally contains time t (with a short tail after the last ball). */
export function pointAt(analysis: Analysis | null, t: number): Point | null {
  if (!analysis) return null
  return analysis.points.find((p) => t >= p.start_s - 0.25 && t <= p.end_s + 0.75) ?? null
}

/** Most recent shot at time t inside the current point, if any. */
export function shotAt(shots: TimelineShot[], t: number): TimelineShot | null {
  let current: TimelineShot | null = null
  for (const shot of shots) {
    if (shot.time_s <= t + 0.02) current = shot
    else break
  }
  if (!current) return null
  const { point } = current
  return t <= point.end_s + 0.75 ? current : null
}

/** Plain-language landing description for a shot, from the receiver's view. */
export function describeLanding(shot: Shot): string | null {
  if (shot.landing_x === null || shot.landing_y === null) return null
  if (shot.result === 'out') return 'Landed out'
  const depth = shot.landing_y < 1 / 3 ? 'short' : shot.landing_y < 2 / 3 ? 'mid-court' : 'deep'
  const side =
    shot.landing_x < 1 / 3 ? "receiver's left" : shot.landing_x < 2 / 3 ? 'middle' : "receiver's right"
  return `Landed ${depth}, ${side}`
}
