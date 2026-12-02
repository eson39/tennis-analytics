import { RiDeleteBinLine, RiVideoLine } from '@remixicon/react'
import type { Match } from '../services/api'
import { cx } from '../lib/cx'
import { StatusChip } from './ui'

interface MatchListProps {
  matches: Match[]
  isLoading: boolean
  selectedMatchId: string | null
  onSelect: (matchId: string) => void
  onRemove: (matchId: string) => void
  removingMatchId?: string | null
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function MatchList({
  matches,
  isLoading,
  selectedMatchId,
  onSelect,
  onRemove,
  removingMatchId = null,
}: MatchListProps) {
  return (
    <nav aria-label="Matches" className="flex min-h-0 flex-col gap-1">
      <p className="px-2 pb-1 text-caption text-text-tertiary">
        Matches{matches.length > 0 ? ` · ${matches.length}` : ''}
      </p>

      {isLoading ? (
        <p className="px-2 text-body text-text-secondary">Loading matches…</p>
      ) : matches.length === 0 ? (
        <p className="px-2 text-body text-text-secondary">No matches yet.</p>
      ) : (
        <ul className="flex flex-col gap-0.5">
          {matches.map((match) => {
            const selected = match.match_id === selectedMatchId
            const removing = match.match_id === removingMatchId
            return (
              <li key={match.match_id} className="group relative">
                <button
                  type="button"
                  onClick={() => onSelect(match.match_id)}
                  disabled={removing}
                  aria-current={selected ? 'true' : undefined}
                  className={cx(
                    'flex w-full cursor-pointer items-center gap-2.5 rounded-2lg border border-transparent py-2 ps-2 pe-9 text-left',
                    'outline-none focus-visible:ring-2 focus-visible:ring-accent-500',
                    selected
                      ? 'bg-white shadow-[0_0_0_1px_var(--color-accent-500),inset_0_1px_0_0_rgb(255_255_255/0.25)]'
                      : 'hover:bg-neutral-200/70',
                    removing && 'opacity-50',
                  )}
                >
                  <RiVideoLine
                    className={cx(
                      'size-[18px] shrink-0',
                      selected ? 'text-accent-600' : 'text-neutral-400',
                    )}
                    aria-hidden
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-body font-medium text-text-primary">
                      {match.original_filename}
                    </span>
                    <span className="flex items-center gap-1.5 text-caption font-normal text-text-secondary">
                      {formatDate(match.created_at)}
                      <StatusChip status={match.status} progress={match.progress} />
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onRemove(match.match_id)}
                  disabled={removing}
                  aria-label={`Remove ${match.original_filename}`}
                  className={cx(
                    'absolute end-1.5 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-neutral-400',
                    'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100',
                    'hover:bg-rose-50 hover:text-rose-600 outline-none focus-visible:ring-2 focus-visible:ring-accent-500',
                    '[@media(hover:none)]:opacity-100',
                  )}
                >
                  <RiDeleteBinLine className="size-4" aria-hidden />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </nav>
  )
}
