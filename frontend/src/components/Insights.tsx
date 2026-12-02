import { useState } from 'react'
import type { AnalysisResponse, PlayerKey, Point, PointOutcome } from '../services/api'
import type { TimelineShot } from '../lib/timeline'
import { PLAYER_COLORS, PLAYER_SHORT, formatTimecode } from '../lib/court'
import { cx } from '../lib/cx'
import { LandingHeatmap } from './LandingHeatmap'
import { TextTabs } from './ui'

type View = 'summary' | 'players' | 'points'

const PLAYERS: PlayerKey[] = ['player_1', 'opponent']

const REASON: Record<Point['outcome_reason'], string> = {
  out: 'Last ball out',
  unreturned: 'Last shot not returned',
  video_ended: 'Video ended mid-rally',
  unclear: 'Result not detected',
}

function Metric({ value, unit, label }: { value: string; unit?: string; label: string }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-3xl leading-none font-semibold tracking-tight text-foreground tabular-nums">
        {value}
        {unit ? <span className="ms-1 text-base font-medium text-faint">{unit}</span> : null}
      </p>
      <p className="text-sm text-muted">{label}</p>
    </div>
  )
}

function Summary({ data }: { data: AnalysisResponse }) {
  const { summary } = data
  const fastest = Math.max(0, ...PLAYERS.map((k) => summary.players[k].max_speed_kmh ?? 0))
  const distance = PLAYERS.reduce((t, k) => t + (summary.players[k].movement?.distance_m ?? 0), 0)
  const points = summary.total_points
  return (
    <div className="flex flex-col gap-8">
      <p className="max-w-xl text-lg leading-relaxed text-foreground/90">
        {points} {points === 1 ? 'point' : 'points'} and {summary.total_shots} shots.{' '}
        {summary.wins + summary.losses > 0 ? (
          <>
            P1 won <strong className="font-semibold">{summary.wins}</strong> and lost{' '}
            <strong className="font-semibold">{summary.losses}</strong>.
          </>
        ) : (
          <span className="text-muted">No point has a result yet.</span>
        )}
      </p>
      <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3">
        <Metric value={fastest ? fastest.toFixed(0) : '—'} unit="km/h" label="Fastest shot" />
        <Metric value={String(summary.longest_rally)} unit="shots" label="Longest rally" />
        <Metric value={distance.toFixed(0)} unit="m" label="Ground covered" />
      </div>
    </div>
  )
}

function Players({ data }: { data: AnalysisResponse }) {
  return (
    <div className="grid gap-10 sm:grid-cols-2">
      {PLAYERS.map((key) => {
        const p = data.summary.players[key]
        const facts = [
          `${p.shots} ${p.shots === 1 ? 'shot' : 'shots'}`,
          p.avg_speed_kmh ? `${p.avg_speed_kmh.toFixed(0)} km/h average` : null,
          p.movement ? `${p.movement.distance_m.toFixed(1)} m covered` : null,
        ].filter(Boolean)
        return (
          <div key={key} className="flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <span className="size-2 rounded-full" style={{ backgroundColor: PLAYER_COLORS[key] }} aria-hidden />
              <p className="text-sm font-medium text-foreground">{data.analysis.player_labels[key]}</p>
            </div>
            <LandingHeatmap
              grid={p.landing_grid}
              landings={p.landings}
              color={PLAYER_COLORS[key]}
              title="Where their shots landed"
            />
            <p className="text-sm text-muted">{facts.join(' · ')}</p>
          </div>
        )
      })}
    </div>
  )
}

const OUTCOMES: { value: PointOutcome; label: string }[] = [
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
  { value: 'unknown', label: '?' },
]

function Points({
  data,
  time,
  currentShot,
  onSeek,
  onOutcomeChange,
  savingPointId,
  editsAreLocal,
}: {
  data: AnalysisResponse
  time: number
  currentShot: TimelineShot | null
  onSeek: (t: number) => void
  onOutcomeChange: (pointId: number, outcome: PointOutcome) => void
  savingPointId: number | null
  editsAreLocal: boolean
}) {
  const points = data.analysis.points
  if (points.length === 0) {
    return <p className="text-sm text-muted">No rallies detected in this video.</p>
  }
  return (
    <ul className="divide-y divide-border">
      {points.map((point) => {
        const active = time >= point.start_s - 0.25 && time <= point.end_s + 0.75
        return (
          <li key={point.point_id} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3 first:pt-0">
            <button
              type="button"
              onClick={() => onSeek(point.start_s)}
              className="flex cursor-pointer items-baseline gap-3 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
            >
              <span className={cx('text-sm font-medium', active ? 'text-foreground' : 'text-muted')}>
                Point {point.point_id}
              </span>
              <span className="font-mono text-xs text-faint tabular-nums">{formatTimecode(point.start_s)}</span>
            </button>

            {/* Each shot is one dot in its hitter's color; click to play from it. */}
            <div className="flex items-center gap-1.5" aria-label={`${point.rally_length} shots`}>
              {point.shots.map((shot) => {
                const isCurrent =
                  currentShot?.point.point_id === point.point_id && currentShot.shot_id === shot.shot_id
                return (
                  <button
                    key={shot.shot_id}
                    type="button"
                    onClick={() => onSeek(Math.max(0, shot.time_s - 0.2))}
                    title={`${PLAYER_SHORT[shot.hitter]} ${shot.shot_type}${shot.result === 'out' ? ', out' : ''}`}
                    aria-label={`Shot ${shot.shot_id}: ${PLAYER_SHORT[shot.hitter]} ${shot.shot_type}`}
                    className="flex size-5 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                  >
                    <span
                      className={cx(
                        'rounded-full transition-[scale] duration-150 ease-out',
                        isCurrent ? 'size-2.5 ring-2 ring-foreground/20' : 'size-2',
                        shot.result === 'out' && 'opacity-40',
                      )}
                      style={{ backgroundColor: PLAYER_COLORS[shot.hitter] }}
                    />
                  </button>
                )
              })}
            </div>

            <div className="ms-auto flex items-center gap-3">
              <span className="hidden text-xs text-faint sm:inline">
                {point.outcome_source === 'manual'
                  ? editsAreLocal
                    ? 'Edited in this browser'
                    : 'Edited'
                  : REASON[point.outcome_reason]}
              </span>
              <div
                role="radiogroup"
                aria-label={`P1 result for point ${point.point_id}`}
                className={cx('flex gap-0.5', savingPointId === point.point_id && 'opacity-60')}
              >
                {OUTCOMES.map((o) => {
                  const selected = point.outcome === o.value
                  return (
                    <button
                      key={o.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => onOutcomeChange(point.point_id, o.value)}
                      className={cx(
                        'h-7 min-w-9 cursor-pointer rounded-md px-2 text-xs outline-none',
                        'transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-accent/60',
                        selected ? 'bg-foreground text-white' : 'text-faint hover:bg-black/5 hover:text-foreground',
                      )}
                    >
                      {o.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export function Insights(props: {
  data: AnalysisResponse
  time: number
  currentShot: TimelineShot | null
  onSeek: (t: number) => void
  onOutcomeChange: (pointId: number, outcome: PointOutcome) => void
  savingPointId: number | null
  editsAreLocal: boolean
}) {
  const [view, setView] = useState<View>('summary')
  return (
    <section className="flex flex-col gap-6 pt-6">
      <TextTabs<View>
        id="insights"
        label="Match analysis"
        value={view}
        onChange={setView}
        tabs={[
          { value: 'summary', label: 'Summary' },
          { value: 'players', label: 'Players' },
          { value: 'points', label: 'Points' },
        ]}
      />
      {view === 'summary' ? <Summary data={props.data} /> : null}
      {view === 'players' ? <Players data={props.data} /> : null}
      {view === 'points' ? <Points {...props} /> : null}
    </section>
  )
}
