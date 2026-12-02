import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { AlertTriangle, CircleDot, Footprints, Grid2x2, Loader2, User } from 'lucide-react'
import type {
  AnalysisResponse,
  CourtData,
  Match,
  PlayerKey,
  PointOutcome,
  TrackingData,
} from '../services/api'
import {
  HAS_BACKEND,
  getAnalysis,
  getCourt,
  getTracking,
  isProcessingStatus,
  matchVideoUrl,
  updatePointOutcome,
} from '../services/api'
import { flattenShots, pointAt, shotAt } from '../lib/timeline'
import { useVideo } from '../lib/useVideo'
import { formatTimecode } from '../lib/court'
import { CourtMinimap } from './CourtMinimap'
import { CurrentShot } from './CurrentShot'
import { PlayerPanels, PointsTable, StatStrip } from './AnalysisPanels'
import { Scrubber, type OverlayLayer } from './Scrubber'
import { VideoOverlay } from './VideoOverlay'
import { Banner, TextTabs } from './ui'

type CourtView = 'live' | PlayerKey

const enter = (i: number) => ({ '--i': i }) as CSSProperties

export function MatchView({ match }: { match: Match }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [court, setCourt] = useState<CourtData | null>(null)
  const [tracking, setTracking] = useState<TrackingData | null>(null)
  const [data, setData] = useState<AnalysisResponse | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [courtView, setCourtView] = useState<CourtView>('live')
  const [savingPointId, setSavingPointId] = useState<number | null>(null)
  const [layers, setLayers] = useState({ court: true, players: true, feet: false, ball: true })

  const video = useVideo(videoRef, tracking?.fps ?? 30, match.match_id)

  useEffect(() => {
    // MatchView remounts per match (keyed by match_id), so no reset needed.
    let cancelled = false
    ;(async () => {
      try {
        const [c, t, a] = await Promise.all([
          match.has_court ? getCourt(match.match_id) : null,
          match.has_tracking ? getTracking(match.match_id) : null,
          match.has_analysis ? getAnalysis(match.match_id) : null,
        ])
        if (cancelled) return
        setCourt(c)
        setTracking(t)
        setData(a)
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load analysis')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [match.match_id, match.has_court, match.has_tracking, match.has_analysis])

  const analysis = data?.analysis ?? null
  const shots = useMemo(() => flattenShots(analysis), [analysis])
  const currentShot = shotAt(shots, video.time)
  const currentPoint = pointAt(analysis, video.time)
  const shotsSoFar = shots.filter((s) => s.time_s <= video.time + 0.02).length

  // Keyboard: Space play/pause, ←/→ frame, Shift+←/→ previous/next shot, 1/2/3 speed.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null
      if (target?.closest('input:not([type=range]), textarea, select, [contenteditable=true]')) return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === ' ') {
        if (target?.closest('button')) return
        e.preventDefault()
        video.toggle()
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        const dir = e.key === 'ArrowRight' ? 1 : -1
        if (e.shiftKey) {
          const t = video.time
          const target =
            dir > 0
              ? shots.find((s) => s.time_s > t + 0.25)
              : [...shots].reverse().find((s) => s.time_s < t - 0.45)
          if (target) video.seek(Math.max(0, target.time_s - 0.2))
        } else {
          video.step(dir)
        }
      } else if (e.key === '1' || e.key === '2' || e.key === '3') {
        video.setRate([0.25, 0.5, 1][Number(e.key) - 1])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [video, shots])

  async function handleOutcome(pointId: number, outcome: PointOutcome) {
    setSavingPointId(pointId)
    try {
      setData(await updatePointOutcome(match.match_id, pointId, outcome))
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to save point result')
    } finally {
      setSavingPointId(null)
    }
  }

  const processing = isProcessingStatus(match.status)
  const overlayLayers: OverlayLayer[] = [
    { key: 'court', label: 'Court', icon: Grid2x2, on: layers.court, set: (on) => setLayers((l) => ({ ...l, court: on })) },
    { key: 'players', label: 'Players', icon: User, on: layers.players, set: (on) => setLayers((l) => ({ ...l, players: on })) },
    { key: 'feet', label: 'Feet', icon: Footprints, on: layers.feet, set: (on) => setLayers((l) => ({ ...l, feet: on })) },
    { key: 'ball', label: 'Ball', icon: CircleDot, on: layers.ball, set: (on) => setLayers((l) => ({ ...l, ball: on })) },
  ]

  const pillPoint = currentShot
    ? `Point ${currentShot.point.point_id} · Shot ${currentShot.index}/${currentShot.point.rally_length}`
    : currentPoint
      ? `Point ${currentPoint.point_id}`
      : null

  return (
    <div className="flex flex-col gap-3">
      {processing ? (
        <div className="card flex flex-col gap-2.5 px-4 py-3" role="status">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2 text-muted">
              <Loader2 className="size-4 text-accent motion-safe:animate-spin" aria-hidden />
              {match.error_message ?? 'Tracking the court, players and ball'}
            </span>
            <span className="font-mono text-xs text-foreground tabular-nums">
              {Math.round((match.progress ?? 0) * 100)}%
            </span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-black/5">
            <div
              className="h-full origin-left rounded-full bg-accent transition-transform duration-300 ease-out"
              style={{ transform: `scaleX(${Math.max(match.progress ?? 0, 0.03)})` }}
            />
          </div>
        </div>
      ) : null}
      {match.status === 'failed' ? (
        <Banner tone="red" icon={AlertTriangle}>
          Processing failed{match.error_message ? `: ${match.error_message}` : '.'}
        </Banner>
      ) : null}
      {match.status === 'completed' && match.error_message ? (
        <Banner tone="amber" icon={AlertTriangle}>
          {match.error_message}
        </Banner>
      ) : null}
      {loadError ? (
        <Banner tone="red" icon={AlertTriangle}>
          {loadError}
        </Banner>
      ) : null}

      {/* contents below lg: the video block becomes a child of the page column,
          so its sticky positioning lasts for the whole scroll. */}
      <div className="contents lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-3">
        {/* Video + scrubber: sticky at the top on small screens. */}
        <div
          className="enter sticky top-14 z-20 -mx-4 flex flex-col gap-2 bg-background/90 px-4 pt-2 pb-2 backdrop-blur-sm lg:static lg:mx-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none"
          style={enter(0)}
        >
          <div className="relative overflow-hidden rounded-xl bg-black outline outline-1 -outline-offset-1 outline-black/10">
            <video
              ref={videoRef}
              key={match.match_id}
              playsInline
              preload="auto"
              onClick={video.toggle}
              className="aspect-video w-full cursor-pointer"
              src={matchVideoUrl(match)}
            >
              Your browser does not support video playback.
            </video>
            <VideoOverlay
              videoRef={videoRef}
              court={court}
              tracking={tracking}
              showCourtKeypoints={layers.court}
              showBoxes={layers.players}
              showMarkers={layers.feet}
              showBall={layers.ball}
              currentTime={video.time}
            />
            {/* Glass pills (opticon). */}
            {pillPoint ? (
              <span className="pointer-events-none absolute top-3 left-3 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                {pillPoint}
              </span>
            ) : null}
            <span className="pointer-events-none absolute top-3 right-3 rounded-full bg-black/55 px-2.5 py-1 font-mono text-[11px] text-white tabular-nums backdrop-blur-sm">
              {formatTimecode(video.time)}
            </span>
          </div>
          <Scrubber video={video} analysis={analysis} shots={shots} layers={overlayLayers} />
        </div>

        <aside className="flex flex-col gap-3">
          <section className="enter card flex flex-col gap-3 p-4" style={enter(1)}>
            <div className="flex items-center justify-between gap-2">
              <p className="label">Court</p>
              <TextTabs<CourtView>
                id="court-view"
                label="Court view"
                value={courtView}
                onChange={setCourtView}
                tabs={[
                  { value: 'live', label: 'Live' },
                  { value: 'player_1', label: 'P1 heat', disabled: !analysis },
                  { value: 'opponent', label: 'P2 heat', disabled: !analysis },
                ]}
              />
            </div>
            <div className="mx-auto aspect-[17/34.77] w-full max-w-[164px] overflow-hidden rounded-lg">
              <CourtMinimap
                tracking={tracking}
                analysis={analysis}
                currentTime={video.time}
                heatmapFor={courtView === 'live' ? null : courtView}
              />
            </div>
            <p className="text-xs leading-relaxed text-faint">
              {courtView === 'live'
                ? 'Dots show each player now, with their last 1.5 s of movement. Lime dots mark where the ball bounced.'
                : `Where ${courtView === 'player_1' ? 'P1' : 'P2'} stood during the video. Darker means more time.`}
            </p>
          </section>
          <div className="enter" style={enter(2)}>
            <CurrentShot
              shot={currentShot}
              point={currentPoint}
              time={video.time}
              labels={analysis?.player_labels ?? {}}
            />
          </div>
        </aside>
      </div>

      {data ? (
        <>
          <StatStrip data={data} shotsSoFar={shotsSoFar} index={3} />
          <PlayerPanels data={data} index={4} />
          <PointsTable
            data={data}
            time={video.time}
            currentShot={currentShot}
            onSeek={(t) => {
              video.seek(t)
              videoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
            }}
            onOutcomeChange={(id, o) => void handleOutcome(id, o)}
            savingPointId={savingPointId}
            editsAreLocal={!HAS_BACKEND}
            index={6}
          />
        </>
      ) : null}
    </div>
  )
}
