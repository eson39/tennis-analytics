import { ChevronLeft, ChevronRight, Pause, Play, type LucideIcon } from 'lucide-react'
import type { Analysis } from '../services/api'
import type { TimelineShot } from '../lib/timeline'
import type { VideoControls } from '../lib/useVideo'
import { BALL_COLOR, PLAYER_COLORS, PLAYER_SHORT, formatTimecode } from '../lib/court'
import { cx } from '../lib/cx'
import { Kbd } from './ui'

export interface OverlayLayer {
  key: string
  label: string
  icon: LucideIcon
  on: boolean
  set: (on: boolean) => void
}

const RATES = [0.25, 0.5, 1]

function Tick({
  left,
  label,
  onSeek,
  children,
}: {
  left: number
  label: string
  onSeek: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onSeek}
      aria-label={label}
      className="group/tick absolute top-1/2 flex h-6 w-3 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center outline-none"
      style={{ left: `${left}%` }}
    >
      {children}
      {/* Tooltip: opacity + scale(0.97) from the tick, 150ms ease-out,
          hover-capable pointers only (Tailwind 4 hover: compiles under
          @media (hover: hover)). */}
      <span
        className={cx(
          'pointer-events-none absolute bottom-full mb-1.5 origin-bottom rounded-md bg-foreground px-2 py-1 text-[11px] whitespace-nowrap text-white',
          'scale-[0.97] opacity-0 transition-[opacity,scale] duration-150 ease-out',
          'group-hover/tick:scale-100 group-hover/tick:opacity-100 group-focus-visible/tick:scale-100 group-focus-visible/tick:opacity-100',
        )}
      >
        {label}
      </span>
    </button>
  )
}

export function Scrubber({
  video,
  analysis,
  shots,
  layers,
}: {
  video: VideoControls
  analysis: Analysis | null
  shots: TimelineShot[]
  layers: OverlayLayer[]
}) {
  const { time, duration, playing } = video
  const pct = (t: number) => (duration > 0 ? (t / duration) * 100 : 0)
  const bounces = analysis?.events.bounces ?? []

  return (
    <div className="card flex flex-col gap-1.5 px-3 pt-2 pb-2.5 focus-within:ring-1 focus-within:ring-accent/30">
      <div className="relative h-6">
        {/* Rail, point bands, played portion. */}
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-neutral-200" />
        {analysis?.points.map((p) => (
          <div
            key={p.point_id}
            className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-neutral-300"
            style={{ left: `${pct(p.start_s)}%`, width: `${pct(p.end_s - p.start_s)}%` }}
          />
        ))}
        <div
          className="absolute top-1/2 left-0 h-1 -translate-y-1/2 rounded-full bg-foreground/70"
          style={{ width: `${pct(time)}%` }}
        />
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.001}
          value={time}
          onChange={(e) => video.seek(Number(e.target.value))}
          aria-label="Seek"
          aria-valuetext={formatTimecode(time)}
          className="scrub absolute inset-0 h-6 w-full"
        />
        {shots.map((shot) => (
          <Tick
            key={`s-${shot.point.point_id}-${shot.shot_id}`}
            left={pct(shot.time_s)}
            label={`${PLAYER_SHORT[shot.hitter]} ${shot.shot_type}${
              shot.speed_kmh ? ` · ${shot.speed_kmh.toFixed(0)} km/h` : ''
            } · ${formatTimecode(shot.time_s)}`}
            onSeek={() => video.seek(Math.max(0, shot.time_s - 0.2))}
          >
            <span
              className="h-3 w-[3px] rounded-full ring-2 ring-white"
              style={{ backgroundColor: PLAYER_COLORS[shot.hitter] }}
            />
          </Tick>
        ))}
        {bounces.map((b) => (
          <Tick
            key={`b-${b.frame_index}`}
            left={pct(b.time_s)}
            label={`Bounce · ${formatTimecode(b.time_s)}`}
            onSeek={() => video.seek(Math.max(0, b.time_s - 0.4))}
          >
            <span
              className="size-1.5 rounded-full ring-2 ring-white"
              style={{ backgroundColor: BALL_COLOR }}
            />
          </Tick>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex items-center gap-0.5">
          {/* Icon swap is instant: play/pause is keyboard-driven (Space). */}
          <button
            type="button"
            onClick={video.toggle}
            aria-label={playing ? 'Pause' : 'Play'}
            className="press flex size-8 cursor-pointer items-center justify-center rounded-md text-foreground outline-none hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-accent/60"
          >
            {playing ? (
              <Pause className="size-4" fill="currentColor" strokeWidth={0} aria-hidden />
            ) : (
              // Optical nudge: shift the triangle toward its point.
              <Play className="size-4 translate-x-px" fill="currentColor" strokeWidth={0} aria-hidden />
            )}
          </button>
          <button
            type="button"
            onClick={() => video.step(-1)}
            aria-label="Previous frame"
            className="press flex size-7 cursor-pointer items-center justify-center rounded-md text-muted outline-none hover:bg-black/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/60"
          >
            <ChevronLeft className="size-3.5" strokeWidth={2} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => video.step(1)}
            aria-label="Next frame"
            className="press flex size-7 cursor-pointer items-center justify-center rounded-md text-muted outline-none hover:bg-black/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/60"
          >
            <ChevronRight className="size-3.5" strokeWidth={2} aria-hidden />
          </button>
          <span className="ms-2 font-mono text-xs text-muted tabular-nums">
            <span className="text-foreground">{formatTimecode(time)}</span> / {formatTimecode(duration)}
          </span>
        </div>

        <div className="flex items-center gap-0.5" role="group" aria-label="Overlays">
          {layers.map((layer) => (
            <button
              key={layer.key}
              type="button"
              aria-pressed={layer.on}
              onClick={() => layer.set(!layer.on)}
              className={cx(
                'flex h-7 cursor-pointer items-center gap-1.5 rounded-md ps-1.5 pe-2 text-xs outline-none max-sm:px-1.5',
                'transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-accent/60',
                layer.on ? 'bg-black/5 text-foreground' : 'text-faint hover:text-muted',
              )}
            >
              <layer.icon className="size-3.5" strokeWidth={1.75} aria-hidden />
              <span className="max-sm:sr-only">{layer.label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-0.5" role="group" aria-label="Playback speed">
            {RATES.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={video.rate === r}
                onClick={() => video.setRate(r)}
                className={cx(
                  'h-6 cursor-pointer rounded px-1.5 font-mono text-[11px] tabular-nums outline-none',
                  'transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-accent/60',
                  video.rate === r ? 'bg-foreground text-white' : 'text-muted hover:text-foreground',
                )}
              >
                {r}×
              </button>
            ))}
          </div>
          <span className="hidden items-center gap-1 text-[11px] text-faint 2xl:flex">
            <Kbd>Space</Kbd> play <Kbd>←</Kbd>
            <Kbd>→</Kbd> frame <Kbd>⇧</Kbd>+<Kbd>←</Kbd>
            <Kbd>→</Kbd> shot
          </span>
        </div>
      </div>
    </div>
  )
}
