import { useEffect, useRef, useState } from 'react'
import type {
  AnalysisResponse,
  CourtData,
  Match,
  PlayerKey,
  PointOutcome,
  TrackingData,
} from '../services/api'
import {
  getAnalysis,
  getCourt,
  getTracking,
  isProcessingStatus,
  matchVideoUrl,
  reprocessMatch,
  updatePointOutcome,
} from '../services/api'
import {
  RiAlertLine,
  RiBasketballLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiErrorWarningLine,
  RiFootprintLine,
  RiLayoutGridLine,
  RiLoader4Line,
  RiRefreshLine,
  RiUserLine,
} from '@remixicon/react'
import { Button, Notice, SegmentedControl, StatusChip, TogglePill } from './ui'
import { CourtMinimap } from './CourtMinimap'
import { MatchStats } from './MatchStats'
import { VideoOverlay } from './VideoOverlay'

type CourtView = 'live' | PlayerKey

interface MatchPlayerProps {
  match: Match
  onClose: () => void
  onRemove: () => void
  onMatchUpdate: (match: Match) => void
  isRemoving?: boolean
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function MatchPlayer({
  match,
  onClose,
  onRemove,
  onMatchUpdate,
  isRemoving = false,
}: MatchPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [court, setCourt] = useState<CourtData | null>(null)
  const [tracking, setTracking] = useState<TrackingData | null>(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isReprocessing, setIsReprocessing] = useState(false)
  const [showCourtKeypoints, setShowCourtKeypoints] = useState(true)
  const [showBoxes, setShowBoxes] = useState(true)
  const [showMarkers, setShowMarkers] = useState(true)
  const [showBall, setShowBall] = useState(true)
  const [analysis, setAnalysis] = useState<AnalysisResponse | null>(null)
  const [heatmapFor, setHeatmapFor] = useState<PlayerKey | null>(null)
  const [savingPointId, setSavingPointId] = useState<number | null>(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video) {
      return
    }
    const onTimeUpdate = () => setCurrentTime(video.currentTime)
    const onSeeked = () => setCurrentTime(video.currentTime)
    video.addEventListener('timeupdate', onTimeUpdate)
    video.addEventListener('seeked', onSeeked)
    return () => {
      video.removeEventListener('timeupdate', onTimeUpdate)
      video.removeEventListener('seeked', onSeeked)
    }
  }, [match.match_id])

  useEffect(() => {
    let cancelled = false

    async function loadArtifacts() {
      setLoadError(null)
      setCourt(null)
      setTracking(null)
      setAnalysis(null)

      try {
        if (match.has_court) {
          const nextCourt = await getCourt(match.match_id)
          if (!cancelled) {
            setCourt(nextCourt)
          }
        }
        if (match.has_tracking) {
          const nextTracking = await getTracking(match.match_id)
          if (!cancelled) {
            setTracking(nextTracking)
          }
        }
        if (match.has_analysis) {
          const nextAnalysis = await getAnalysis(match.match_id)
          if (!cancelled) {
            setAnalysis(nextAnalysis)
          }
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load analytics')
        }
      }
    }

    void loadArtifacts()
    return () => {
      cancelled = true
    }
  }, [match.match_id, match.has_court, match.has_tracking, match.has_analysis, match.status])

  function seekTo(seconds: number) {
    const video = videoRef.current
    if (!video) return
    video.currentTime = seconds
    setCurrentTime(seconds)
    video.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  async function handleOutcomeChange(pointId: number, outcome: PointOutcome) {
    setSavingPointId(pointId)
    setLoadError(null)
    try {
      setAnalysis(await updatePointOutcome(match.match_id, pointId, outcome))
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to save point result')
    } finally {
      setSavingPointId(null)
    }
  }

  async function handleReprocess() {
    setIsReprocessing(true)
    setLoadError(null)
    try {
      const status = await reprocessMatch(match.match_id)
      onMatchUpdate({
        ...match,
        status: status.status,
        progress: status.progress,
        error_message: status.error_message,
        has_tracking: status.has_tracking,
        has_court: status.has_court,
        has_analysis: status.has_analysis,
      })
      setCourt(null)
      setTracking(null)
      setAnalysis(null)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to reprocess')
    } finally {
      setIsReprocessing(false)
    }
  }

  const processing = isProcessingStatus(match.status)
  const progressPct = Math.round((match.progress ?? 0) * 100)

  const layers = [
    { label: 'Court', icon: RiLayoutGridLine, on: showCourtKeypoints, set: setShowCourtKeypoints },
    { label: 'Players', icon: RiUserLine, on: showBoxes, set: setShowBoxes },
    { label: 'Feet', icon: RiFootprintLine, on: showMarkers, set: setShowMarkers },
    { label: 'Ball', icon: RiBasketballLine, on: showBall, set: setShowBall },
  ]

  return (
    <div className="flex flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border-default px-6 py-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <h1 className="truncate text-title text-text-primary">{match.original_filename}</h1>
          <StatusChip status={match.status} progress={match.progress} />
          <span className="hidden text-caption font-normal text-text-tertiary sm:inline">
            {formatBytes(match.file_size_bytes)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="small"
            leadingIcon={RiRefreshLine}
            onClick={() => void handleReprocess()}
            disabled={isRemoving || isReprocessing || processing}
          >
            {isReprocessing ? 'Queuing…' : 'Reprocess'}
          </Button>
          <Button
            size="small"
            variant="danger"
            iconOnly
            leadingIcon={RiDeleteBinLine}
            onClick={onRemove}
            disabled={isRemoving}
            aria-label="Remove match"
            title="Remove match"
          />
          <Button
            size="small"
            iconOnly
            leadingIcon={RiCloseLine}
            onClick={onClose}
            disabled={isRemoving}
            aria-label="Close match"
            title="Close match"
          />
        </div>
      </header>

      <div className="flex flex-col gap-6 p-6">
        {processing ? (
          <div className="flex flex-col gap-2 rounded-2lg bg-accent-50 px-3 py-2.5" role="status">
            <div className="flex items-center justify-between gap-3 text-body text-accent-700">
              <span className="flex items-center gap-2">
                <RiLoader4Line className="size-4 motion-safe:animate-spin" aria-hidden />
                {match.error_message ?? 'Tracking the court, players and ball'}
              </span>
              <span className="font-medium tabular-nums">{progressPct}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-accent-100">
              <div
                className="h-full rounded-full bg-accent-500 transition-[width] duration-300 ease-out"
                style={{ width: `${Math.max(progressPct, 3)}%` }}
              />
            </div>
          </div>
        ) : null}

        {match.status === 'failed' ? (
          <Notice tone="error" icon={RiErrorWarningLine}>
            Processing failed{match.error_message ? `: ${match.error_message}` : '.'}
          </Notice>
        ) : null}

        {match.status === 'completed' && match.error_message ? (
          <Notice tone="warning" icon={RiAlertLine}>
            {match.error_message}
          </Notice>
        ) : null}

        {loadError ? (
          <Notice tone="error" icon={RiErrorWarningLine}>
            {loadError}
          </Notice>
        ) : null}

        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_216px]">
          <div className="flex min-w-0 flex-col gap-3">
            <div className="relative overflow-hidden rounded-xl bg-neutral-950 outline outline-1 -outline-offset-1 outline-black/10">
              <video
                ref={videoRef}
                key={match.match_id}
                controls
                playsInline
                className="aspect-video w-full"
                src={matchVideoUrl(match)}
              >
                Your browser does not support video playback.
              </video>
              <VideoOverlay
                videoRef={videoRef}
                court={court}
                tracking={tracking}
                showCourtKeypoints={showCourtKeypoints}
                showBoxes={showBoxes}
                showMarkers={showMarkers}
                showBall={showBall}
                currentTime={currentTime}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Video overlays">
              <span className="me-1 text-caption text-text-tertiary">Overlays</span>
              {layers.map((layer) => (
                <TogglePill key={layer.label} pressed={layer.on} onChange={layer.set} icon={layer.icon}>
                  {layer.label}
                </TogglePill>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {/* 16px radius = 12px court radius + 4px padding (concentric). */}
            <div className="rounded-2xl bg-background-secondary p-1">
              <div className="mx-auto aspect-[17/34.77] w-full max-w-[208px] overflow-hidden rounded-xl">
                <CourtMinimap
                  tracking={tracking}
                  analysis={analysis?.analysis ?? null}
                  currentTime={currentTime}
                  heatmapFor={heatmapFor}
                />
              </div>
            </div>
            <SegmentedControl<CourtView>
              label="Court view"
              value={heatmapFor ?? 'live'}
              onChange={(value) => setHeatmapFor(value === 'live' ? null : value)}
              segments={[
                { value: 'live', label: 'Live' },
                {
                  value: 'player_1',
                  disabled: !analysis,
                  label: (
                    <>
                      <span className="size-2 rounded-full bg-p1" aria-hidden />
                      P1
                    </>
                  ),
                },
                {
                  value: 'opponent',
                  disabled: !analysis,
                  label: (
                    <>
                      <span className="size-2 rounded-full bg-p2" aria-hidden />
                      P2
                    </>
                  ),
                },
              ]}
            />
            <p className="px-1 text-caption font-normal text-text-secondary">
              {heatmapFor
                ? `Where ${heatmapFor === 'player_1' ? 'P1' : 'P2'} spent the rally. Darker means more time.`
                : 'Players with their last 1.5 s of movement. Yellow dots are bounces.'}
            </p>
          </div>
        </div>

        {analysis ? (
          <MatchStats
            data={analysis}
            currentTime={currentTime}
            onSeek={seekTo}
            onOutcomeChange={(id, outcome) => void handleOutcomeChange(id, outcome)}
            savingPointId={savingPointId}
          />
        ) : null}

        <p className="font-mono text-caption font-normal text-text-tertiary">match_id {match.match_id}</p>
      </div>
    </div>
  )
}
