import { useEffect, useState } from 'react'
import {
  RiBarChartBoxLine,
  RiErrorWarningLine,
  RiFocus3Line,
  RiRadarLine,
  RiVideoUploadLine,
} from '@remixicon/react'
import { Notice } from './components/ui'
import { MatchList } from './components/MatchList'
import { MatchPlayer } from './components/MatchPlayer'
import { VideoUpload } from './components/VideoUpload'
import {
  deleteMatch,
  getMatch,
  getMatchStatus,
  isProcessingStatus,
  listMatches,
  type Match,
} from './services/api'

export default function App() {
  const [matches, setMatches] = useState<Match[]>([])
  const [selectedMatch, setSelectedMatch] = useState<Match | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [removingMatchId, setRemovingMatchId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function refreshMatches(preferredMatchId?: string) {
    setError(null)
    const nextMatches = await listMatches()
    setMatches(nextMatches)

    const preferred =
      (preferredMatchId
        ? nextMatches.find((match) => match.match_id === preferredMatchId)
        : undefined) ??
      nextMatches.find((match) => match.match_id === selectedMatch?.match_id) ??
      null

    setSelectedMatch(preferred)
  }

  useEffect(() => {
    let cancelled = false

    async function load() {
      try {
        await refreshMatches()
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load matches')
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    void load()

    return () => {
      cancelled = true
    }
    // Initial load only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Poll status while any visible match is still processing.
  useEffect(() => {
    const activeIds = matches
      .filter((match) => isProcessingStatus(match.status))
      .map((match) => match.match_id)

    if (activeIds.length === 0) {
      return
    }

    const interval = window.setInterval(() => {
      void (async () => {
        try {
          const updates = await Promise.all(activeIds.map((id) => getMatchStatus(id)))
          setMatches((prev) =>
            prev.map((match) => {
              const update = updates.find((item) => item.match_id === match.match_id)
              if (!update) {
                return match
              }
              return {
                ...match,
                status: update.status,
                progress: update.progress,
                error_message: update.error_message,
                has_tracking: update.has_tracking,
                has_court: update.has_court,
                has_analysis: update.has_analysis,
              }
            }),
          )

          setSelectedMatch((prev) => {
            if (!prev) {
              return prev
            }
            const update = updates.find((item) => item.match_id === prev.match_id)
            if (!update) {
              return prev
            }
            return {
              ...prev,
              status: update.status,
              progress: update.progress,
              error_message: update.error_message,
              has_tracking: update.has_tracking,
              has_court: update.has_court,
              has_analysis: update.has_analysis,
            }
          })
        } catch {
          // Keep polling; transient errors should not clear the UI.
        }
      })()
    }, 1500)

    return () => window.clearInterval(interval)
  }, [matches])

  async function handleSelect(matchId: string) {
    setError(null)
    try {
      const match = await getMatch(matchId)
      setSelectedMatch(match)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load match')
    }
  }

  async function handleUploaded(matchId: string) {
    setIsLoading(true)
    try {
      await refreshMatches(matchId)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh matches')
    } finally {
      setIsLoading(false)
    }
  }

  async function handleRemove(matchId: string) {
    const match = matches.find((item) => item.match_id === matchId)
    const label = match?.original_filename ?? 'this match'
    const confirmed = window.confirm(`Remove ${label}? This cannot be undone.`)
    if (!confirmed) {
      return
    }

    setRemovingMatchId(matchId)
    setError(null)

    try {
      await deleteMatch(matchId)
      const nextMatches = matches.filter((item) => item.match_id !== matchId)
      setMatches(nextMatches)
      if (selectedMatch?.match_id === matchId) {
        setSelectedMatch(null)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove match')
    } finally {
      setRemovingMatchId(null)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background-secondary lg:flex-row">
      <aside className="flex w-full shrink-0 flex-col gap-5 px-4 pt-5 pb-4 lg:sticky lg:top-0 lg:h-dvh lg:w-[300px] lg:overflow-y-auto lg:overscroll-contain lg:ps-5 lg:pe-3">
        <div className="flex items-center gap-2.5 px-1">
          <span className="flex size-8 items-center justify-center rounded-lg bg-button-primary text-white">
            <RiFocus3Line className="size-[18px]" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-title leading-5 text-text-primary">CourtVision</p>
            <p className="text-caption font-normal text-text-secondary">Tennis match analytics</p>
          </div>
        </div>

        <VideoUpload onUploaded={handleUploaded} disabled={isLoading} />

        <MatchList
          matches={matches}
          isLoading={isLoading}
          selectedMatchId={selectedMatch?.match_id ?? null}
          onSelect={handleSelect}
          onRemove={handleRemove}
          removingMatchId={removingMatchId}
        />
      </aside>

      <main className="min-w-0 flex-1 p-2 lg:ps-0">
        <div className="surface min-h-[calc(100dvh-16px)] rounded-2xl">
          {error ? (
            <div className="px-6 pt-6">
              <Notice tone="error" icon={RiErrorWarningLine}>
                {error}
              </Notice>
            </div>
          ) : null}

          {selectedMatch ? (
            <MatchPlayer
              match={selectedMatch}
              onClose={() => setSelectedMatch(null)}
              onRemove={() => void handleRemove(selectedMatch.match_id)}
              onMatchUpdate={(next) => {
                setSelectedMatch(next)
                setMatches((prev) =>
                  prev.map((item) => (item.match_id === next.match_id ? next : item)),
                )
              }}
              isRemoving={removingMatchId === selectedMatch.match_id}
            />
          ) : (
            <EmptyState hasMatches={matches.length > 0} />
          )}
        </div>
      </main>
    </div>
  )
}

function EmptyState({ hasMatches }: { hasMatches: boolean }) {
  const steps = [
    { icon: RiVideoUploadLine, title: 'Upload a rally', body: 'Broadcast-style footage from behind a baseline works best.' },
    { icon: RiRadarLine, title: 'We track it', body: 'Court lines, both players and the ball, frame by frame.' },
    { icon: RiBarChartBoxLine, title: 'Review the match', body: 'Shots, bounces, points, speeds and heatmaps.' },
  ]
  return (
    <div className="flex min-h-[calc(100dvh-18px)] flex-col items-center justify-center gap-8 px-6 py-16 text-center">
      <div className="enter flex max-w-md flex-col items-center gap-2" style={{ '--i': 0 } as React.CSSProperties}>
        <h1 className="text-xl font-semibold tracking-tight text-text-primary">
          {hasMatches ? 'Pick a match to review' : 'Analyze your first match'}
        </h1>
        <p className="text-body text-text-secondary">
          {hasMatches
            ? 'Choose a match from the sidebar to watch it with tracking, stats and the court view.'
            : 'Upload a match video from the sidebar. Processing a short rally takes about a minute.'}
        </p>
      </div>
      <ol className="grid w-full max-w-2xl gap-3 sm:grid-cols-3">
        {steps.map((step, index) => (
          <li
            key={step.title}
            className="enter flex flex-col items-start gap-3 rounded-2xl bg-background-secondary p-4 text-left"
            style={{ '--i': index + 1 } as React.CSSProperties}
          >
            <span className="flex rounded-md bg-white p-1.5 shadow-[0_1px_1px_0_rgb(0_0_0/0.05)]">
              <step.icon className="size-5 text-neutral-950" aria-hidden />
            </span>
            <div>
              <p className="text-body font-medium text-text-primary">{step.title}</p>
              <p className="mt-0.5 text-body text-text-secondary">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
