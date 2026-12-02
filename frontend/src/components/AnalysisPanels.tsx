import type { CSSProperties } from 'react'
import type {
  AnalysisResponse,
  PlayerKey,
  PlayerSummary,
  Point,
  PointOutcome,
} from '../services/api'
import type { TimelineShot } from '../lib/timeline'
import { PLAYER_COLORS, PLAYER_SHORT, formatTimecode } from '../lib/court'
import { cx } from '../lib/cx'
import { LandingHeatmap } from './LandingHeatmap'
import { Chip } from './ui'

const PLAYERS: PlayerKey[] = ['player_1', 'opponent']

const enter = (i: number) => ({ '--i': i }) as CSSProperties

function fmt(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined) return '—'
  return value.toFixed(digits)
}

/* ------------------------------------------------------------------------- */

export function StatStrip({
  data,
  shotsSoFar,
  index,
}: {
  data: AnalysisResponse
  shotsSoFar: number
  index: number
}) {
  const { summary } = data
  const fastest = Math.max(0, ...PLAYERS.map((k) => summary.players[k].max_speed_kmh ?? 0))
  const distance = PLAYERS.reduce((t, k) => t + (summary.players[k].movement?.distance_m ?? 0), 0)
  const decided = summary.wins + summary.losses

  const stats: { label: string; value: string; unit?: string; note?: string }[] = [
    {
      label: 'Points',
      value: String(summary.total_points),
      note: summary.unknown_outcomes ? `${summary.unknown_outcomes} without a result` : 'all have a result',
    },
    {
      label: 'P1 record',
      value: `${summary.wins}–${summary.losses}`,
      note: decided ? `${Math.round((summary.wins / decided) * 100)}% won` : 'no results yet',
    },
    {
      label: 'Shots',
      value: String(summary.total_shots),
      note: `${Math.min(shotsSoFar, summary.total_shots)} played so far`,
    },
    {
      label: 'Avg rally',
      value: summary.average_rally_length.toFixed(1),
      note: `shots per point, longest ${summary.longest_rally}`,
    },
    { label: 'Fastest shot', value: fastest ? fastest.toFixed(0) : '—', unit: 'km/h' },
    { label: 'Ground covered', value: distance.toFixed(0), unit: 'm', note: 'both players combined' },
  ]

  return (
    <section
      className="enter card grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6"
      style={enter(index)}
      aria-label="Match totals"
    >
      {stats.map((s, i) => (
        <div
          key={s.label}
          className={cx(
            'flex flex-col gap-1 px-4 py-3.5',
            // Hairline dividers between cells at every breakpoint.
            'border-border max-sm:[&:nth-child(n+3)]:border-t max-sm:[&:nth-child(even)]:border-l',
            'sm:max-xl:[&:nth-child(n+4)]:border-t sm:max-xl:[&:not(:nth-child(3n+1))]:border-l',
            i > 0 && 'xl:border-l',
          )}
        >
          <p className="label">{s.label}</p>
          <p className="text-2xl leading-8 font-semibold tracking-tight text-foreground tabular-nums">
            {s.value}
            {s.unit ? <span className="ms-1 text-sm font-medium text-muted">{s.unit}</span> : null}
          </p>
          {s.note ? <p className="text-xs text-faint">{s.note}</p> : null}
        </div>
      ))}
    </section>
  )
}

/* ------------------------------------------------------------------------- */

function PlayerPanel({
  playerKey,
  label,
  summary,
  index,
}: {
  playerKey: PlayerKey
  label: string
  summary: PlayerSummary
  index: number
}) {
  const movement = summary.movement
  const types = Object.entries(summary.shot_types).sort((a, b) => b[1] - a[1])
  const rows: [string, string, string?][] = [
    ['Shots', String(summary.shots)],
    ['In', fmt(summary.in_percentage), '%'],
    ['Avg shot speed', fmt(summary.avg_speed_kmh), 'km/h'],
    ['Top shot speed', fmt(summary.max_speed_kmh), 'km/h'],
    ['Distance', fmt(movement?.distance_m, 1), 'm'],
    ['Top movement speed', fmt(movement?.max_speed_kmh, 1), 'km/h'],
  ]

  return (
    <section className="enter card flex flex-col gap-4 p-4" style={enter(index)}>
      <header className="flex flex-wrap items-center gap-2">
        <span className="size-2 rounded-full" style={{ backgroundColor: PLAYER_COLORS[playerKey] }} aria-hidden />
        <h3 className="text-sm font-semibold text-foreground">{label}</h3>
        <div className="ms-auto flex flex-wrap gap-1">
          {types.map(([type, count]) => (
            <Chip key={type} tone={playerKey === 'player_1' ? 'cyan' : 'amber'}>
              <span className="capitalize">{type}</span> {count}
            </Chip>
          ))}
        </div>
      </header>
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_140px]">
        <dl className="divide-y divide-border">
          {rows.map(([k, v, unit]) => (
            <div key={k} className="flex items-baseline justify-between gap-3 py-2 first:pt-0">
              <dt className="text-sm text-muted">{k}</dt>
              <dd className="text-sm font-medium text-foreground tabular-nums">
                {v}
                {unit && v !== '—' ? <span className="ms-0.5 text-faint">{unit}</span> : null}
              </dd>
            </div>
          ))}
        </dl>
        <LandingHeatmap
          grid={summary.landing_grid}
          landings={summary.landings}
          color={PLAYER_COLORS[playerKey]}
          title="Where shots landed"
        />
      </div>
    </section>
  )
}

export function PlayerPanels({ data, index }: { data: AnalysisResponse; index: number }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {PLAYERS.map((key, i) => (
        <PlayerPanel
          key={key}
          playerKey={key}
          label={data.analysis.player_labels[key]}
          summary={data.summary.players[key]}
          index={index + i}
        />
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------------- */

const REASON: Record<Point['outcome_reason'], string> = {
  out: 'Last ball out',
  unreturned: 'Last shot not returned',
  video_ended: 'Video ended mid-rally',
  unclear: 'Result not detected',
}

const OUTCOMES: { value: PointOutcome; label: string }[] = [
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
  { value: 'unknown', label: '?' },
]

export function PointsTable({
  data,
  time,
  currentShot,
  onSeek,
  onOutcomeChange,
  savingPointId,
  editsAreLocal,
  index,
}: {
  data: AnalysisResponse
  time: number
  currentShot: TimelineShot | null
  onSeek: (t: number) => void
  onOutcomeChange: (pointId: number, outcome: PointOutcome) => void
  savingPointId: number | null
  editsAreLocal: boolean
  index: number
}) {
  const points = data.analysis.points
  return (
    <section className="enter card overflow-hidden" style={enter(index)} aria-label="Points">
      <header className="flex items-baseline justify-between gap-3 px-4 pt-3.5 pb-3">
        <p className="label">Points</p>
        <p className="text-xs text-faint">Click a time or shot to play from there</p>
      </header>
      {points.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-muted">No rallies detected in this video.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-y border-border text-xs text-faint">
                <th scope="col" className="py-2 ps-4 pe-2 font-medium">#</th>
                <th scope="col" className="px-2 py-2 font-medium">Start</th>
                <th scope="col" className="px-2 py-2 font-medium">Rally</th>
                <th scope="col" className="px-2 py-2 font-medium">Shots</th>
                <th scope="col" className="py-2 ps-2 pe-4 font-medium">P1 result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {points.map((point) => {
                const active = time >= point.start_s - 0.25 && time <= point.end_s + 0.75
                return (
                  <tr key={point.point_id} className={cx(active && 'bg-cyan-500/[0.04]')}>
                    <td className="py-2.5 ps-4 pe-2 align-top tabular-nums text-faint">
                      <span className="flex items-center gap-1.5">
                        {active ? <span className="size-1.5 rounded-full bg-accent" aria-hidden /> : null}
                        {point.point_id}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 align-top">
                      <button
                        type="button"
                        onClick={() => onSeek(point.start_s)}
                        className="cursor-pointer rounded-sm font-mono text-xs text-accent-ink tabular-nums outline-none hover:underline focus-visible:ring-2 focus-visible:ring-accent/60"
                      >
                        {formatTimecode(point.start_s)}
                      </button>
                    </td>
                    <td className="px-2 py-2.5 align-top tabular-nums text-foreground">{point.rally_length}</td>
                    <td className="px-2 py-2.5 align-top">
                      <div className="flex flex-wrap gap-1">
                        {point.shots.map((shot) => {
                          const isCurrent =
                            currentShot?.point.point_id === point.point_id &&
                            currentShot.shot_id === shot.shot_id
                          const played = time >= shot.time_s
                          return (
                            <button
                              key={shot.shot_id}
                              type="button"
                              onClick={() => onSeek(Math.max(0, shot.time_s - 0.2))}
                              aria-current={isCurrent ? 'true' : undefined}
                              title={`${shot.speed_kmh ? `${shot.speed_kmh.toFixed(0)} km/h · ` : ''}${formatTimecode(shot.time_s)}`}
                              className={cx(
                                'press inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ring-1 ring-inset outline-none focus-visible:ring-2 focus-visible:ring-accent/60',
                                shot.hitter === 'player_1'
                                  ? 'bg-cyan-500/10 text-cyan-700 ring-cyan-500/25'
                                  : 'bg-amber-500/10 text-amber-700 ring-amber-500/25',
                                active && !played && 'opacity-45',
                                isCurrent && 'ring-2 ring-foreground/70',
                              )}
                            >
                              <span className="font-semibold">{PLAYER_SHORT[shot.hitter]}</span>
                              {shot.shot_type}
                              {shot.result === 'out' ? <span className="text-red-600">· out</span> : null}
                            </button>
                          )
                        })}
                      </div>
                    </td>
                    <td className="py-2 ps-2 pe-4 align-top">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <div
                          role="radiogroup"
                          aria-label={`Result of point ${point.point_id}`}
                          className={cx(
                            'flex rounded-md border border-border bg-white p-0.5',
                            savingPointId === point.point_id && 'opacity-60',
                          )}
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
                                  'h-6 min-w-9 cursor-pointer rounded px-2 text-xs outline-none',
                                  'transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-accent/60',
                                  selected
                                    ? o.value === 'won'
                                      ? 'bg-emerald-500/10 font-medium text-emerald-700'
                                      : o.value === 'lost'
                                        ? 'bg-red-500/10 font-medium text-red-700'
                                        : 'bg-black/5 font-medium text-foreground'
                                    : 'text-faint hover:text-muted',
                                )}
                              >
                                {o.label}
                              </button>
                            )
                          })}
                        </div>
                        <span className="text-xs whitespace-nowrap text-faint">
                          {point.outcome_source === 'manual'
                            ? editsAreLocal
                              ? 'Edited · saved in this browser only'
                              : 'Edited'
                            : REASON[point.outcome_reason]}
                        </span>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
