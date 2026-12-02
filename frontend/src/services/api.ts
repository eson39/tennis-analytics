export type MatchStatus =
  | 'uploaded'
  | 'queued'
  | 'processing'
  | 'analyzing'
  | 'completed'
  | 'failed'

export interface Match {
  match_id: string
  status: MatchStatus
  original_filename: string
  content_type: string | null
  file_size_bytes: number
  created_at: string
  video_url: string
  progress: number | null
  error_message: string | null
  has_tracking: boolean
  has_court: boolean
  has_analysis: boolean
}

export interface MatchCreateResponse {
  match_id: string
  status: MatchStatus
  original_filename: string
  created_at: string
}

export interface MatchStatusResponse {
  match_id: string
  status: MatchStatus
  progress: number | null
  error_message: string | null
  has_tracking: boolean
  has_court: boolean
  has_analysis: boolean
}

export interface CourtData {
  method: string
  num_keypoints: number
  keypoints: number[][]
  frame_index: number
  frame_width: number
  frame_height: number
  fps: number
  frame_count: number
  homography?: number[][] | null
  reprojection_error_m?: number | null
}

export interface TrackedPlayer {
  track_id: number
  source_track_id?: number
  bbox: [number, number, number, number]
  center: [number, number]
  foot: [number, number]
  /** Foot position on the court in meters (see COURT in lib/court.ts). */
  court_xy?: [number, number]
}

export interface TrackedBall {
  xy: [number, number]
  interpolated: boolean
}

export interface TrackingFrame {
  frame_index: number
  timestamp_ms: number
  players: TrackedPlayer[]
  ball?: TrackedBall | null
}

export interface TrackingData {
  fps: number
  frame_width: number
  frame_height: number
  frame_count: number
  frame_stride: number
  chosen_source_track_ids: number[]
  has_ball?: boolean
  frames: TrackingFrame[]
}

export type PlayerKey = 'player_1' | 'opponent'
export type PointOutcome = 'won' | 'lost' | 'unknown'

export interface Shot {
  shot_id: number
  hitter: PlayerKey
  shot_type: string
  /** Receiver-relative: 0 = receiver's left sideline, 1 = right sideline. */
  landing_x: number | null
  /** Receiver-relative: 0 = net, 1 = receiver's baseline. */
  landing_y: number | null
  result: 'in_play' | 'out'
  time_s: number
  hitter_court_xy: [number, number] | null
  landing_court_xy: [number, number] | null
  landing_time_s: number | null
  speed_kmh: number | null
}

export interface Point {
  point_id: number
  outcome: PointOutcome
  outcome_source: 'auto' | 'manual'
  outcome_reason: 'out' | 'unreturned' | 'video_ended' | 'unclear'
  rally_length: number
  start_s: number
  end_s: number
  server: PlayerKey | null
  started_in_video: boolean
  shots: Shot[]
}

export interface MovementStats {
  distance_m: number
  avg_speed_kmh: number | null
  max_speed_kmh: number
  avg_position: [number, number]
  position_grid: {
    x_range: [number, number]
    y_range: [number, number]
    cells: number[][]
  }
}

export interface BounceEvent {
  time_s: number
  frame_index: number
  image_xy: [number, number]
  court_xy: [number, number]
}

export interface Analysis {
  analyzed_player: PlayerKey
  player_labels: Record<PlayerKey, string>
  events: {
    hits: { time_s: number; frame_index: number; hitter: PlayerKey }[]
    bounces: BounceEvent[]
  }
  points: Point[]
  movement: Record<PlayerKey, MovementStats | null>
}

export interface PlayerSummary {
  shots: number
  landings_tracked: number
  out: number
  in_percentage: number | null
  avg_speed_kmh: number | null
  max_speed_kmh: number | null
  shot_types: Record<string, number>
  /** grid[depth][width]; depth 0 = near the net, width 0 = receiver's left. */
  landing_grid: number[][]
  landings: { x: number; y: number }[]
  movement: MovementStats | null
}

export interface MatchSummary {
  total_points: number
  wins: number
  losses: number
  unknown_outcomes: number
  average_rally_length: number
  longest_rally: number
  total_shots: number
  valid_landings: number
  players: Record<PlayerKey, PlayerSummary>
}

export interface AnalysisResponse {
  match_id: string
  analysis: Analysis
  summary: MatchSummary
}

/**
 * Two data sources:
 * - backend mode: VITE_API_BASE_URL is set (or VITE_BACKEND=1 for the local
 *   dev proxy). Full app: list, upload, reprocess, delete, saved edits.
 * - demo mode: neither is set (the Vercel build). One bundled, pre-analyzed
 *   match under /demo, read-only except point edits kept in localStorage.
 */
const API_BASE: string = import.meta.env.VITE_API_BASE_URL ?? ''
export const HAS_BACKEND = Boolean(API_BASE) || import.meta.env.VITE_BACKEND === '1'

const DEMO_ID = 'demo'
const DEMO_EDITS_KEY = 'courtvision:demo-point-edits'

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return response.json() as Promise<T>
}

function demoEdits(): Record<string, PointOutcome> {
  try {
    return JSON.parse(localStorage.getItem(DEMO_EDITS_KEY) ?? '{}')
  } catch {
    return {}
  }
}

/** Recompute the won/lost totals after local edits (mirrors summarize()). */
function applyDemoEdits(data: AnalysisResponse): AnalysisResponse {
  const edits = demoEdits()
  const points = data.analysis.points.map((p) =>
    edits[p.point_id] ? { ...p, outcome: edits[p.point_id], outcome_source: 'manual' as const } : p,
  )
  const wins = points.filter((p) => p.outcome === 'won').length
  const losses = points.filter((p) => p.outcome === 'lost').length
  return {
    ...data,
    analysis: { ...data.analysis, points },
    summary: {
      ...data.summary,
      wins,
      losses,
      unknown_outcomes: points.length - wins - losses,
    },
  }
}

async function readError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { detail?: string }
    return data.detail ?? `Request failed (${response.status})`
  } catch {
    return `Request failed (${response.status})`
  }
}

export async function listMatches(): Promise<Match[]> {
  if (!HAS_BACKEND) {
    return [await getJson<Match>('/demo/match.json')].map((m) => ({ ...m, match_id: DEMO_ID }))
  }
  return getJson<Match[]>(`${API_BASE}/matches`)
}

export async function getMatch(matchId: string): Promise<Match> {
  if (!HAS_BACKEND) {
    return { ...(await getJson<Match>('/demo/match.json')), match_id: DEMO_ID }
  }
  return getJson<Match>(`${API_BASE}/matches/${matchId}`)
}

export async function getMatchStatus(matchId: string): Promise<MatchStatusResponse> {
  const response = await fetch(`${API_BASE}/matches/${matchId}/status`)
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return response.json()
}

export async function uploadMatch(file: File): Promise<MatchCreateResponse> {
  const formData = new FormData()
  formData.append('file', file)

  const response = await fetch(`${API_BASE}/matches`, {
    method: 'POST',
    body: formData,
  })

  if (!response.ok) {
    throw new Error(await readError(response))
  }

  return response.json()
}

export async function reprocessMatch(matchId: string): Promise<MatchStatusResponse> {
  const response = await fetch(`${API_BASE}/matches/${matchId}/process`, {
    method: 'POST',
  })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return response.json()
}

export async function deleteMatch(matchId: string): Promise<void> {
  const response = await fetch(`${API_BASE}/matches/${matchId}`, {
    method: 'DELETE',
  })

  if (!response.ok) {
    throw new Error(await readError(response))
  }
}

export async function getCourt(matchId: string): Promise<CourtData> {
  if (!HAS_BACKEND) {
    return getJson<CourtData>('/demo/court.json')
  }
  return (await getJson<{ court: CourtData }>(`${API_BASE}/matches/${matchId}/court`)).court
}

export async function getTracking(matchId: string): Promise<TrackingData> {
  if (!HAS_BACKEND) {
    return getJson<TrackingData>('/demo/tracking.json')
  }
  return (await getJson<{ tracking: TrackingData }>(`${API_BASE}/matches/${matchId}/tracking`))
    .tracking
}

export async function getAnalysis(matchId: string): Promise<AnalysisResponse> {
  if (!HAS_BACKEND) {
    const analysis = await getJson<Analysis>('/demo/analysis.json')
    const summary = await getJson<MatchSummary>('/demo/summary.json')
    return applyDemoEdits({ match_id: DEMO_ID, analysis, summary })
  }
  return getJson<AnalysisResponse>(`${API_BASE}/matches/${matchId}/analysis`)
}

export async function updatePointOutcome(
  matchId: string,
  pointId: number,
  outcome: PointOutcome,
): Promise<AnalysisResponse> {
  if (!HAS_BACKEND) {
    const edits = demoEdits()
    edits[pointId] = outcome
    localStorage.setItem(DEMO_EDITS_KEY, JSON.stringify(edits))
    return getAnalysis(matchId)
  }
  const response = await fetch(`${API_BASE}/matches/${matchId}/points/${pointId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ outcome }),
  })
  if (!response.ok) {
    throw new Error(await readError(response))
  }
  return response.json()
}

export function matchVideoUrl(match: Match): string {
  return HAS_BACKEND ? `${API_BASE}${match.video_url}` : match.video_url
}

export function isProcessingStatus(status: MatchStatus): boolean {
  return status === 'queued' || status === 'processing' || status === 'analyzing'
}
