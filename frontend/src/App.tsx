import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, ChevronsUpDown, Loader2, RotateCw, Trash2, Upload, Video } from 'lucide-react'
import { MotionConfig } from 'motion/react'
import {
  HAS_BACKEND,
  deleteMatch,
  getMatchStatus,
  isProcessingStatus,
  listMatches,
  reprocessMatch,
  uploadMatch,
  type Match,
} from './services/api'
import { MatchView } from './components/MatchView'
import { Banner, Button, StatusChip } from './components/ui'

const REPO_URL = 'https://github.com/eson39/tennis-analytics'

export default function App() {
  const [matches, setMatches] = useState<Match[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  async function refresh(preferId?: string) {
    const next = await listMatches()
    setMatches(next)
    setSelectedId((current) => {
      if (preferId && next.some((m) => m.match_id === preferId)) return preferId
      if (current && next.some((m) => m.match_id === current)) return current
      return next[0]?.match_id ?? null
    })
  }

  useEffect(() => {
    refresh()
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load matches'))
      .finally(() => setLoading(false))
  }, [])

  // Backend mode: poll matches that are still processing.
  useEffect(() => {
    if (!HAS_BACKEND) return
    const active = matches.filter((m) => isProcessingStatus(m.status)).map((m) => m.match_id)
    if (active.length === 0) return
    const timer = window.setInterval(async () => {
      try {
        const updates = await Promise.all(active.map(getMatchStatus))
        setMatches((prev) =>
          prev.map((m) => {
            const u = updates.find((x) => x.match_id === m.match_id)
            return u ? { ...m, ...u } : m
          }),
        )
      } catch {
        // Keep polling through transient errors.
      }
    }, 1500)
    return () => window.clearInterval(timer)
  }, [matches])

  async function handleUpload(file: File) {
    setUploading(true)
    setError(null)
    try {
      const created = await uploadMatch(file)
      await refresh(created.match_id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function handleReprocess(id: string) {
    try {
      const status = await reprocessMatch(id)
      setMatches((prev) => prev.map((m) => (m.match_id === id ? { ...m, ...status } : m)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reprocess')
    }
  }

  async function handleDelete(match: Match) {
    if (!window.confirm(`Remove ${match.original_filename}? This deletes the video and its analysis.`)) return
    try {
      await deleteMatch(match.match_id)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove match')
    }
  }

  const selected = matches.find((m) => m.match_id === selectedId) ?? null

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-dvh flex-col">
        <header className="sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-3 px-4 lg:px-6">
            <a href="/" className="flex shrink-0 items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-accent/60">
              <CourtMark />
              <span className="text-[15px] font-semibold tracking-tight text-foreground">CourtVision</span>
            </a>

            {selected ? (
              <>
                <span className="text-neutral-300 select-none" aria-hidden>
                  /
                </span>
                <MatchSwitcher matches={matches} selected={selected} onSelect={setSelectedId} />
                {selected.status !== 'completed' ? (
                  <span className="hidden sm:inline-flex">
                    <StatusChip status={selected.status} progress={selected.progress} />
                  </span>
                ) : null}
              </>
            ) : null}

            <div className="ms-auto flex items-center gap-1">
              {HAS_BACKEND && selected ? (
                <>
                  <Button
                    variant="ghost"
                    iconOnly
                    icon={RotateCw}
                    aria-label="Reprocess match"
                    title="Reprocess"
                    disabled={isProcessingStatus(selected.status)}
                    onClick={() => void handleReprocess(selected.match_id)}
                  />
                  <Button
                    variant="ghost"
                    iconOnly
                    icon={Trash2}
                    aria-label="Remove match"
                    title="Remove"
                    onClick={() => void handleDelete(selected)}
                  />
                </>
              ) : null}
              {HAS_BACKEND ? (
                <>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="video/mp4,video/quicktime,video/webm,video/x-matroska,video/avi,.mp4,.mov,.webm,.mkv,.avi"
                    className="sr-only"
                    tabIndex={-1}
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (file) void handleUpload(file)
                    }}
                  />
                  <Button
                    variant="primary"
                    icon={uploading ? Loader2 : Upload}
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                    className="ms-1 [&_svg]:data-[busy=true]:animate-spin"
                    data-busy={uploading}
                  >
                    {uploading ? 'Uploading…' : 'Upload'}
                  </Button>
                </>
              ) : null}
              <a
                href={REPO_URL}
                target="_blank"
                rel="noreferrer"
                aria-label="Source on GitHub"
                className="press flex size-8 items-center justify-center rounded-md text-muted outline-none hover:bg-black/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent/60"
              >
                <GitHubMark />
              </a>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-4 lg:px-6 lg:py-6">
          {error ? (
            <div className="mb-3">
              <Banner tone="red" icon={AlertTriangle}>
                {error}
              </Banner>
            </div>
          ) : null}

          {loading ? (
            <Quiet icon={Loader2} spin title="Loading" />
          ) : selected ? (
            <MatchView key={selected.match_id} match={selected} />
          ) : (
            <Quiet
              icon={Video}
              title="No matches yet"
              body={
                HAS_BACKEND
                  ? 'Upload a match video. Broadcast-style footage from behind a baseline works best.'
                  : 'The demo match failed to load. Reload the page to try again.'
              }
            />
          )}
        </main>
      </div>
    </MotionConfig>
  )
}

/* Quiet centered state (opticon empty state). */
function Quiet({
  icon: Icon,
  title,
  body,
  spin = false,
}: {
  icon: typeof Video
  title: string
  body?: string
  spin?: boolean
}) {
  return (
    <div className="flex flex-col items-center gap-3 py-24 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl border border-border bg-white">
        <Icon className={spin ? 'size-6 text-faint motion-safe:animate-spin' : 'size-6 text-faint'} strokeWidth={1.5} aria-hidden />
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-sm text-muted">{title}</p>
        {body ? <p className="max-w-xs text-xs text-faint">{body}</p> : null}
      </div>
    </div>
  )
}

function MatchSwitcher({
  matches,
  selected,
  onSelect,
}: {
  matches: Match[]
  selected: Match
  onSelect: (id: string) => void
}) {
  if (matches.length <= 1) {
    return <span className="min-w-0 truncate text-sm text-muted">{selected.original_filename}</span>
  }
  return (
    <label className="relative flex min-w-0 items-center">
      <span className="sr-only">Match</span>
      <select
        value={selected.match_id}
        onChange={(e) => onSelect(e.target.value)}
        className="h-8 max-w-[260px] min-w-0 cursor-pointer appearance-none truncate rounded-md bg-transparent ps-2 pe-7 text-sm text-foreground outline-none hover:bg-black/5 focus-visible:ring-2 focus-visible:ring-accent/60"
      >
        {matches.map((m) => (
          <option key={m.match_id} value={m.match_id}>
            {m.original_filename} · {new Date(m.created_at).toLocaleDateString()}
          </option>
        ))}
      </select>
      <ChevronsUpDown className="pointer-events-none absolute end-2 size-3.5 text-faint" aria-hidden />
    </label>
  )
}

/* Wordmark glyph: a court outline in a dark tile. */
function CourtMark() {
  return (
    <span className="flex size-6 items-center justify-center rounded-md bg-foreground">
      <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" aria-hidden>
        <g className="text-white" strokeWidth="1.2">
          <rect x="3.5" y="1.5" width="9" height="13" rx="0.5" />
          <path d="M3.5 8h9M8 4.5v7M3.5 4.5h9M3.5 11.5h9" />
        </g>
        <circle cx="10.5" cy="5.5" r="1.4" fill="#a3e635" stroke="none" />
      </svg>
    </span>
  )
}

function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="currentColor" aria-hidden>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  )
}
