import { AnimatePresence, motion } from 'motion/react'
import type { Point } from '../services/api'
import { describeLanding, type TimelineShot } from '../lib/timeline'
import { PLAYER_COLORS, PLAYER_SHORT, formatTimecode } from '../lib/court'
import { Chip } from './ui'

const SPRING = { type: 'spring', duration: 0.3, bounce: 0 } as const

export function CurrentShot({
  shot,
  point,
  time,
  labels,
}: {
  shot: TimelineShot | null
  point: Point | null
  time: number
  labels: Record<string, string>
}) {
  const key = shot ? `${shot.point.point_id}-${shot.shot_id}` : point ? `p${point.point_id}` : 'idle'
  const landed = shot?.landing_time_s !== null && shot?.landing_time_s !== undefined && time >= shot.landing_time_s

  return (
    <section className="card relative overflow-hidden p-4" aria-live="polite">
      <p className="label">Now</p>
      <div className="relative mt-2 min-h-[88px]">
        {/* initial={false}: the first card shows without animating in. */}
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={key}
            initial={{ opacity: 0, transform: 'translateY(6px)' }}
            animate={{ opacity: 1, transform: 'translateY(0px)' }}
            exit={{ opacity: 0, transform: 'translateY(-6px)' }}
            transition={SPRING}
            className="flex flex-col gap-2"
          >
            {shot ? (
              <>
                <div className="flex items-center gap-2">
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: PLAYER_COLORS[shot.hitter] }}
                    aria-hidden
                  />
                  <p className="text-sm text-muted">
                    {labels[shot.hitter] ?? PLAYER_SHORT[shot.hitter]}
                  </p>
                  <span className="ms-auto font-mono text-[11px] text-faint tabular-nums">
                    Shot {shot.index}/{shot.point.rally_length}
                  </span>
                </div>
                <p className="text-2xl leading-tight font-semibold tracking-tight text-foreground capitalize">
                  {shot.shot_type}
                  {shot.speed_kmh ? (
                    <span className="ms-2 text-base font-medium text-muted tabular-nums normal-case">
                      {shot.speed_kmh.toFixed(0)} km/h
                    </span>
                  ) : null}
                </p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {shot.result === 'out' && landed ? (
                    <Chip tone="red">Out</Chip>
                  ) : landed ? (
                    <Chip tone="lime">{describeLanding(shot)}</Chip>
                  ) : shot.landing_time_s !== null ? (
                    <Chip tone="neutral">Ball in flight</Chip>
                  ) : (
                    <Chip tone="neutral">Bounce not detected</Chip>
                  )}
                </div>
              </>
            ) : point ? (
              <>
                <p className="text-sm text-muted">Point {point.point_id}</p>
                <p className="text-2xl leading-tight font-semibold tracking-tight text-foreground">
                  Rally starting
                </p>
              </>
            ) : (
              <>
                <p className="text-sm text-muted">{formatTimecode(time)}</p>
                <p className="text-2xl leading-tight font-semibold tracking-tight text-faint">
                  Between points
                </p>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  )
}
