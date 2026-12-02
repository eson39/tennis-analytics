import { useEffect, useRef, useState } from 'react'
import { Layers, Pause, Play, type LucideIcon } from 'lucide-react'
import type { Analysis } from '../services/api'
import type { TimelineShot } from '../lib/timeline'
import type { VideoControls } from '../lib/useVideo'
import { BALL_COLOR, PLAYER_COLORS, PLAYER_SHORT, formatTimecode } from '../lib/court'
import { cx } from '../lib/cx'

export interface OverlayLayer {
  key: string
  label: string
  icon: LucideIcon
  on: boolean
  set: (on: boolean) => void
}

const RATES = [1, 0.5, 0.25]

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
      <span
        className={cx(
          'pointer-events-none absolute bottom-full mb-1.5 origin-bottom rounded-md bg-foreground px-2 py-1 text-[11px] whitespace-nowrap text-white capitalize',
          'scale-[0.97] opacity-0 transition-[opacity,scale] duration-150 ease-out',
          'group-hover/tick:scale-100 group-hover/tick:opacity-100 group-focus-visible/tick:scale-100 group-focus-visible/tick:opacity-100',
        )}
      >
        {label}
      </span>
    </button>
  )
}

/* Overlay toggles tucked into a small menu so the bar stays one quiet row. */
function LayersMenu({ layers }: { layers: OverlayLayer[] }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label="Overlay layers"
        title="Layers"
        onClick={() => setOpen((o) => !o)}
        className={cx(
          'press flex size-8 cursor-pointer items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-accent/60',
          open ? 'bg-black/5 text-foreground' : 'text-muted hover:bg-black/5 hover:text-foreground',
        )}
      >
        <Layers className="size-4" strokeWidth={1.75} aria-hidden />
      </button>
      {open ? (
        <div
          role="group"
          aria-label="Overlay layers"
          className="absolute end-0 bottom-full z-30 mb-2 w-44 rounded-lg border border-border bg-white p-1 shadow-[0_8px_24px_-8px_rgb(0_0_0/0.15)]"
        >
          {layers.map((layer) => (
            <button
              key={layer.key}
              type="button"
              role="switch"
              aria-checked={layer.on}
              onClick={() => layer.set(!layer.on)}
              className="flex h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-sm text-foreground outline-none hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-accent/60"
            >
              <layer.icon className="size-3.5 text-muted" strokeWidth={1.75} aria-hidden />
              {layer.label}
              <span
                className={cx(
                  'ms-auto flex h-4 w-7 items-center rounded-full p-0.5 transition-colors duration-150 ease-out',
                  layer.on ? 'bg-foreground' : 'bg-neutral-200',
                )}
                aria-hidden
              >
                <span
                  className={cx(
                    'size-3 rounded-full bg-white transition-transform duration-150 ease-out',
                    layer.on && 'translate-x-3',
                  )}
                />
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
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
  const nextRate = RATES[(RATES.indexOf(video.rate) + 1) % RATES.length] ?? 1

  return (
    <div className="flex items-center gap-2 py-1">
      {/* Icon swap is instant: play/pause is keyboard-driven (Space). */}
      <button
        type="button"
        onClick={video.toggle}
        aria-label={playing ? 'Pause' : 'Play'}
        className="press flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-foreground text-white outline-none hover:bg-neutral-800 focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-1"
      >
        {playing ? (
          <Pause className="size-3.5" fill="currentColor" strokeWidth={0} aria-hidden />
        ) : (
          <Play className="size-3.5 translate-x-px" fill="currentColor" strokeWidth={0} aria-hidden />
        )}
      </button>

      <div className="relative mx-1 h-6 min-w-0 flex-1">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-neutral-200" />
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
            label={`${PLAYER_SHORT[shot.hitter]} ${shot.shot_type}`}
            onSeek={() => video.seek(Math.max(0, shot.time_s - 0.2))}
          >
            <span
              className="h-2.5 w-[3px] rounded-full ring-2 ring-white"
              style={{ backgroundColor: PLAYER_COLORS[shot.hitter] }}
            />
          </Tick>
        ))}
        {bounces.map((b) => (
          <Tick
            key={`b-${b.frame_index}`}
            left={pct(b.time_s)}
            label="Bounce"
            onSeek={() => video.seek(Math.max(0, b.time_s - 0.4))}
          >
            <span className="size-1.5 rounded-full ring-2 ring-white" style={{ backgroundColor: BALL_COLOR }} />
          </Tick>
        ))}
      </div>

      <span className="shrink-0 font-mono text-xs text-muted tabular-nums">{formatTimecode(time)}</span>
      <button
        type="button"
        onClick={() => video.setRate(nextRate)}
        aria-label={`Playback speed ${video.rate}×, switch to ${nextRate}×`}
        className={cx(
          'press h-7 w-11 shrink-0 cursor-pointer rounded-md font-mono text-xs tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-accent/60',
          video.rate === 1 ? 'text-muted hover:bg-black/5 hover:text-foreground' : 'bg-black/5 text-foreground',
        )}
      >
        {video.rate}×
      </button>
      <LayersMenu layers={layers} />
    </div>
  )
}
