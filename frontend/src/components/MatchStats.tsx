import type { CSSProperties } from 'react'
import {
  RiArrowLeftRightLine,
  RiFlashlightLine,
  RiPingPongLine,
  RiRepeat2Line,
  RiRunLine,
  RiTrophyLine,
  type RemixiconComponentType,
} from '@remixicon/react'
import type {
  AnalysisResponse,
  PlayerKey,
  PlayerSummary,
  Point,
  PointOutcome,
} from '../services/api'
import { PLAYER_COLORS, PLAYER_SHORT, formatClock } from '../lib/court'
import { LandingHeatmap } from './LandingHeatmap'
import { cx } from '../lib/cx'
import { Chip, SegmentedControl } from './ui'

interface MatchStatsProps {
  data: AnalysisResponse
  currentTime: number
  onSeek: (seconds: number) => void
  onOutcomeChange: (pointId: number, outcome: PointOutcome) => void
  savingPointId: number | null
}

const PLAYERS: PlayerKey[] = ['player_1', 'opponent']

const REASON_LABEL: Record<Point['outcome_reason'], string> = {
  out: 'Last ball out',
  unreturned: 'Not returned',
  video_ended: 'Video ended mid-rally',
  unclear: 'Unclear',
}

function fmt(value: number | null | undefined, unit = '', digits = 1): string {
  if (value === null || value === undefined) return '—'
  return `${value.toFixed(digits)}${unit}`
}

function enter(i: number): CSSProperties {
  return { '--i': i } as CSSProperties
}

/* KPI tile — BoardUI StatCards: secondary surface, white icon square,
   label, value and an optional chip. */
function StatTile({
  icon: Icon,
  label,
  value,
  chip,
  index,
}: {
  icon: RemixiconComponentType
  label: string
  value: string
  chip?: React.ReactNode
  index: number
}) {
  return (
    <section
      className="enter flex min-h-[120px] min-w-0 flex-col items-start justify-between gap-4 rounded-2xl bg-background-secondary p-4"
      style={enter(index)}
    >
      <span className="flex rounded-md bg-white p-1.5 shadow-[0_1px_1px_0_rgb(0_0_0/0.05)]">
        <Icon className="size-5 text-neutral-950" aria-hidden />
      </span>
      <div className="flex w-full flex-col gap-0.5">
        <p className="text-body text-text-secondary">{label}</p>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-metric whitespace-nowrap tabular-nums text-text-primary">{value}</p>
          {chip}
        </div>
      </div>
    </section>
  )
}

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
  const groups: { title: string; rows: [string, string][] }[] = [
    {
      title: 'Shots',
      rows: [
        ['Shots hit', String(summary.shots)],
        ['Landings tracked', String(summary.landings_tracked)],
        ['In', fmt(summary.in_percentage, '%', 0)],
        ['Avg speed', fmt(summary.avg_speed_kmh, ' km/h', 0)],
        ['Top speed', fmt(summary.max_speed_kmh, ' km/h', 0)],
      ],
    },
    {
      title: 'Movement',
      rows: [
        ['Distance', fmt(movement?.distance_m, ' m', 1)],
        ['Avg speed', fmt(movement?.avg_speed_kmh, ' km/h', 1)],
        ['Top speed', fmt(movement?.max_speed_kmh, ' km/h', 1)],
      ],
    },
  ]

  return (
    <section className="enter surface flex flex-col gap-4 rounded-2xl p-5" style={enter(index)}>
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            className="size-2.5 rounded-full"
            style={{ backgroundColor: PLAYER_COLORS[playerKey] }}
            aria-hidden
          />
          <h3 className="text-title text-text-primary">{label}</h3>
        </div>
        <div className="flex flex-wrap justify-end gap-1">
          {types.map(([type, count]) => (
            <Chip key={type} color={playerKey === 'player_1' ? 'p1' : 'p2'}>
              {type} {count}
            </Chip>
          ))}
        </div>
      </header>

      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_148px]">
        <div className="flex flex-col gap-4">
          {groups.map((group) => (
            <dl key={group.title} className="flex flex-col">
              <p className="pb-1.5 text-caption text-text-tertiary">{group.title}</p>
              {group.rows.map(([k, v]) => (
                <div
                  key={k}
                  className="flex items-baseline justify-between gap-3 border-t border-border-default py-1.5 first-of-type:border-t-0"
                >
                  <dt className="text-body text-text-secondary">{k}</dt>
                  <dd className="text-body font-medium tabular-nums text-text-primary">{v}</dd>
                </div>
              ))}
            </dl>
          ))}
        </div>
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

export function MatchStats({
  data,
  currentTime,
  onSeek,
  onOutcomeChange,
  savingPointId,
}: MatchStatsProps) {
  const { summary, analysis } = data
  const labels = analysis.player_labels
  const fastest = Math.max(
    0,
    ...PLAYERS.map((key) => summary.players[key].max_speed_kmh ?? 0),
  )
  const distance = PLAYERS.reduce(
    (total, key) => total + (summary.players[key].movement?.distance_m ?? 0),
    0,
  )

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-title text-text-primary">Match stats</h2>
        <p className="text-body text-text-secondary">
          Won and lost are from P1's side. Results are detected automatically; correct any point
          in the table and the stats update.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
        <StatTile icon={RiPingPongLine} label="Points" value={String(summary.total_points)} index={0}
          chip={summary.unknown_outcomes > 0 ? <Chip>{summary.unknown_outcomes} open</Chip> : null}
        />
        <StatTile
          icon={RiTrophyLine}
          label="P1 record"
          value={`${summary.wins}–${summary.losses}`}
          index={1}
          chip={
            summary.wins + summary.losses > 0 ? (
              <Chip color={summary.wins >= summary.losses ? 'lime' : 'rose'}>
                {Math.round((summary.wins / (summary.wins + summary.losses)) * 100)}%
              </Chip>
            ) : null
          }
        />
        <StatTile icon={RiRepeat2Line} label="Avg rally" value={summary.average_rally_length.toFixed(1)} index={2}
          chip={<Chip>max {summary.longest_rally}</Chip>}
        />
        <StatTile icon={RiArrowLeftRightLine} label="Shots" value={String(summary.total_shots)} index={3}
          chip={<Chip>{summary.valid_landings} landed</Chip>}
        />
        <StatTile icon={RiFlashlightLine} label="Fastest shot" value={fastest ? `${fastest.toFixed(0)}` : '—'} index={4}
          chip={fastest ? <Chip>km/h</Chip> : null}
        />
        <StatTile icon={RiRunLine} label="Ground covered" value={distance.toFixed(0)} index={5}
          chip={<Chip>m</Chip>}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {PLAYERS.map((key, i) => (
          <PlayerPanel
            key={key}
            playerKey={key}
            label={labels[key]}
            summary={summary.players[key]}
            index={6 + i}
          />
        ))}
      </div>

      <section className="enter surface overflow-hidden rounded-2xl" style={enter(8)}>
        <header className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
          <h3 className="text-title text-text-primary">Points</h3>
          <p className="text-caption font-normal text-text-secondary">
            Click a time or shot to jump the video there
          </p>
        </header>
        {analysis.points.length === 0 ? (
          <p className="px-5 pb-5 text-body text-text-secondary">
            No rallies were detected in this video.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-body">
              <thead>
                <tr className="border-y border-border-default bg-background-secondary text-caption text-text-secondary">
                  <th scope="col" className="py-2 ps-5 pe-3 font-medium">#</th>
                  <th scope="col" className="px-3 py-2 font-medium">Start</th>
                  <th scope="col" className="px-3 py-2 font-medium">Rally</th>
                  <th scope="col" className="px-3 py-2 font-medium">Shots</th>
                  <th scope="col" className="py-2 ps-3 pe-5 font-medium">P1 result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-default">
                {analysis.points.map((point) => {
                  const active = currentTime >= point.start_s && currentTime <= point.end_s + 0.5
                  return (
                    <tr key={point.point_id} className={cx(active && 'bg-accent-50/60')}>
                      <td className="py-3 ps-5 pe-3 tabular-nums text-text-tertiary">{point.point_id}</td>
                      <td className="px-3 py-3">
                        <button
                          type="button"
                          onClick={() => onSeek(point.start_s)}
                          className="cursor-pointer rounded font-mono text-accent-600 tabular-nums outline-none hover:text-accent-700 hover:underline focus-visible:ring-2 focus-visible:ring-accent-500"
                        >
                          {formatClock(point.start_s)}
                        </button>
                      </td>
                      <td className="px-3 py-3 tabular-nums text-text-primary">{point.rally_length}</td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          {point.shots.map((shot) => {
                            const past = currentTime >= shot.time_s
                            return (
                              <button
                                key={shot.shot_id}
                                type="button"
                                onClick={() => onSeek(Math.max(0, shot.time_s - 0.3))}
                                title={`${PLAYER_SHORT[shot.hitter]} ${shot.shot_type}${
                                  shot.speed_kmh ? ` · ${shot.speed_kmh.toFixed(0)} km/h` : ''
                                }${shot.result === 'out' ? ' · out' : ''} · ${formatClock(shot.time_s)}`}
                                className={cx(
                                  'press inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-caption capitalize outline-none focus-visible:ring-2 focus-visible:ring-accent-500',
                                  shot.hitter === 'player_1'
                                    ? 'bg-p1-soft text-p1-text'
                                    : 'bg-p2-soft text-p2-text',
                                  active && !past && 'opacity-50',
                                )}
                              >
                                <span className="font-semibold">{PLAYER_SHORT[shot.hitter]}</span>
                                {shot.shot_type}
                                {shot.result === 'out' ? (
                                  <span className="rounded-sm bg-rose-500 px-1 text-[10px] font-semibold text-white uppercase">
                                    out
                                  </span>
                                ) : null}
                              </button>
                            )
                          })}
                        </div>
                      </td>
                      <td className="py-2 ps-3 pe-5">
                        <div className="flex items-center gap-3">
                          <SegmentedControl<PointOutcome>
                            label={`Result of point ${point.point_id}`}
                            value={point.outcome}
                            onChange={(value) => onOutcomeChange(point.point_id, value)}
                            className={cx('w-[196px]', savingPointId === point.point_id && 'opacity-60')}
                            segments={[
                              { value: 'won', label: 'Won' },
                              { value: 'lost', label: 'Lost' },
                              { value: 'unknown', label: '?' },
                            ]}
                          />
                          <span className="text-caption font-normal whitespace-nowrap text-text-secondary">
                            {point.outcome_source === 'manual' ? 'Set by you' : REASON_LABEL[point.outcome_reason]}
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
    </div>
  )
}
