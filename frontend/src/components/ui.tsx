import { Fragment, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { motion } from 'motion/react'
import type { LucideIcon } from 'lucide-react'
import type { MatchStatus } from '../services/api'
import { cx } from '../lib/cx'

/* Button — shadcn new-york sizing (h-8 / size-8), monochrome primary like the
   portfolio, hairline secondary, quiet ghost. */
type ButtonVariant = 'primary' | 'secondary' | 'ghost'

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-foreground text-white hover:bg-neutral-800 disabled:bg-neutral-300',
  secondary:
    'border border-border bg-white text-foreground hover:border-neutral-300 hover:bg-neutral-50 disabled:text-faint',
  ghost: 'text-muted hover:bg-black/5 hover:text-foreground disabled:text-faint',
}

export function Button({
  variant = 'secondary',
  icon: Icon,
  iconOnly = false,
  className,
  children,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant
  icon?: LucideIcon
  iconOnly?: boolean
}) {
  return (
    <button
      type={type}
      className={cx(
        'press inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md text-sm font-medium whitespace-nowrap select-none',
        'outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-1',
        'disabled:cursor-not-allowed',
        iconOnly ? 'size-8' : Icon ? 'h-8 ps-2.5 pe-3' : 'h-8 px-3',
        BUTTON_VARIANT[variant],
        className,
      )}
      {...props}
    >
      {Icon ? <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden /> : null}
      {children}
    </button>
  )
}

/* Chip — opticon status chip: tinted /10 fill, -700 text (light theme),
   /20 inset ring, rounded-full. */
type ChipTone = 'neutral' | 'cyan' | 'amber' | 'emerald' | 'red' | 'lime'

const CHIP_TONE: Record<ChipTone, string> = {
  neutral: 'bg-neutral-500/10 text-neutral-600 ring-neutral-500/20',
  cyan: 'bg-cyan-500/10 text-cyan-700 ring-cyan-500/25',
  amber: 'bg-amber-500/10 text-amber-700 ring-amber-500/25',
  emerald: 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/20',
  red: 'bg-red-500/10 text-red-700 ring-red-500/20',
  lime: 'bg-lime-500/15 text-lime-800 ring-lime-600/25',
}

export function Chip({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: ChipTone
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] leading-4 font-medium whitespace-nowrap tabular-nums ring-1 ring-inset',
        CHIP_TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

const STATUS: Record<MatchStatus, { tone: ChipTone; label: string; live?: boolean }> = {
  uploaded: { tone: 'neutral', label: 'Uploaded' },
  queued: { tone: 'neutral', label: 'Queued', live: true },
  processing: { tone: 'cyan', label: 'Processing', live: true },
  analyzing: { tone: 'cyan', label: 'Analyzing', live: true },
  completed: { tone: 'emerald', label: 'Analyzed' },
  failed: { tone: 'red', label: 'Failed' },
}

export function StatusChip({ status, progress }: { status: MatchStatus; progress?: number | null }) {
  const { tone, label, live } = STATUS[status]
  return (
    <Chip tone={tone}>
      {live ? (
        <span className="size-1.5 rounded-full bg-current motion-safe:animate-pulse" aria-hidden />
      ) : null}
      {label}
      {live && typeof progress === 'number' && progress > 0 ? ` ${Math.round(progress * 100)}%` : ''}
    </Chip>
  )
}

/* Kbd — opticon shortcut hint. */
export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-border bg-white px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted">
      {children}
    </kbd>
  )
}

/* TextTabs — portfolio ViewToggle: plain text tabs separated by "/", active
   in foreground with a 1px underline that slides between tabs. */
export interface TextTab<T extends string> {
  value: T
  label: ReactNode
  disabled?: boolean
}

export function TextTabs<T extends string>({
  id,
  value,
  onChange,
  tabs,
  label,
}: {
  id: string
  value: T
  onChange: (value: T) => void
  tabs: TextTab<T>[]
  label: string
}) {
  return (
    <div role="tablist" aria-label={label} className="flex items-center gap-2 text-sm">
      {tabs.map((tab, i) => {
        const selected = tab.value === value
        return (
          <Fragment key={tab.value}>
            {i > 0 ? (
              <span className="text-neutral-300 select-none" aria-hidden>
                /
              </span>
            ) : null}
            <button
              type="button"
              role="tab"
              aria-selected={selected}
              disabled={tab.disabled}
              onClick={() => onChange(tab.value)}
              className={cx(
                'relative inline-flex cursor-pointer items-center gap-1.5 pb-0.5 transition-colors duration-150 ease-out outline-none',
                'focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-accent/60',
                'disabled:cursor-not-allowed disabled:opacity-40',
                selected ? 'text-foreground' : 'text-faint hover:text-muted',
              )}
            >
              {tab.label}
              {selected ? (
                <motion.span
                  layoutId={`${id}-underline`}
                  className="absolute inset-x-0 -bottom-px h-px bg-foreground/40"
                  transition={{ type: 'spring', duration: 0.3, bounce: 0 }}
                  aria-hidden
                />
              ) : null}
            </button>
          </Fragment>
        )
      })}
    </div>
  )
}

/* Banner row for errors and warnings (opticon tinted banner). */
export function Banner({
  tone,
  icon: Icon,
  children,
}: {
  tone: 'red' | 'amber' | 'cyan'
  icon: LucideIcon
  children: ReactNode
}) {
  const styles = {
    red: 'bg-red-500/10 text-red-800 ring-red-500/20',
    amber: 'bg-amber-500/10 text-amber-900 ring-amber-500/25',
    cyan: 'bg-cyan-500/10 text-cyan-900 ring-cyan-500/25',
  }[tone]
  return (
    <div
      className={cx('flex items-start gap-2 rounded-lg px-3 py-2 text-sm ring-1 ring-inset', styles)}
      role={tone === 'red' ? 'alert' : 'status'}
    >
      <Icon className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  )
}
