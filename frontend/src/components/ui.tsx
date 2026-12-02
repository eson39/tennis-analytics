import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { RemixiconComponentType } from '@remixicon/react'
import type { MatchStatus } from '../services/api'
import { cx } from '../lib/cx'

type IconComponent = RemixiconComponentType


/* ---------------------------------------------------------------------------
 * Button — BoardUI variants (primary gradient, secondary, ghost, danger) and
 * sizes (medium 36px / small 32px). Icons render at the size's fixed scale.
 * ------------------------------------------------------------------------- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
type ButtonSize = 'medium' | 'small'

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: ButtonVariant
  size?: ButtonSize
  leadingIcon?: IconComponent
  iconOnly?: boolean
  children?: ReactNode
}

const BUTTON_SIZE: Record<ButtonSize, string> = {
  medium: 'h-9 rounded-2lg px-3 text-sm font-medium',
  small: 'h-8 rounded-lg px-2.5 text-sm font-medium',
}

const BUTTON_ICON_ONLY: Record<ButtonSize, string> = {
  medium: 'size-9 rounded-2lg p-0',
  small: 'size-8 rounded-lg p-0',
}

const BUTTON_ICON: Record<ButtonSize, string> = {
  medium: 'size-5',
  small: 'size-[18px]',
}

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-button-primary text-white',
  secondary:
    'bg-white text-text-primary border border-border-default shadow-[0_1px_1px_0_rgb(0_0_0/0.05)] hover:bg-neutral-100 hover:border-border-hover active:bg-neutral-200 disabled:bg-neutral-100 disabled:text-text-tertiary disabled:shadow-none',
  ghost:
    'bg-accent-50 text-accent-700 hover:bg-accent-100 active:bg-accent-200 disabled:bg-accent-50 disabled:text-accent-300',
  danger:
    'bg-white text-red-600 border border-border-default hover:bg-red-50 hover:border-red-200 active:bg-red-100 disabled:text-red-300 disabled:bg-white',
}

export function Button({
  variant = 'secondary',
  size = 'medium',
  leadingIcon: Icon,
  iconOnly = false,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx(
        'press inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap select-none',
        'outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2',
        'disabled:cursor-not-allowed',
        iconOnly ? BUTTON_ICON_ONLY[size] : BUTTON_SIZE[size],
        // Optical alignment: 2px less padding on the icon side.
        Icon && !iconOnly && (size === 'medium' ? 'ps-2.5' : 'ps-2'),
        BUTTON_VARIANT[variant],
        className,
      )}
      {...props}
    >
      {Icon ? <Icon className={cx(BUTTON_ICON[size], 'shrink-0')} aria-hidden /> : null}
      {children}
    </button>
  )
}

/* ---------------------------------------------------------------------------
 * Chip — BoardUI status chip colors.
 * ------------------------------------------------------------------------- */

type ChipColor = 'lime' | 'rose' | 'yellow' | 'blue' | 'neutral' | 'p1' | 'p2'

const CHIP_COLOR: Record<ChipColor, string> = {
  lime: 'bg-lime-200 text-lime-800',
  rose: 'bg-rose-200 text-rose-800',
  yellow: 'bg-yellow-200 text-yellow-800',
  blue: 'bg-blue-100 text-blue-700',
  neutral: 'bg-neutral-200 text-neutral-600',
  p1: 'bg-p1-soft text-p1-text',
  p2: 'bg-p2-soft text-p2-text',
}

export function Chip({
  color = 'neutral',
  className,
  children,
}: {
  color?: ChipColor
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-caption whitespace-nowrap tabular-nums',
        CHIP_COLOR[color],
        className,
      )}
    >
      {children}
    </span>
  )
}

const STATUS_CHIP: Record<MatchStatus, { color: ChipColor; label: string }> = {
  uploaded: { color: 'neutral', label: 'Uploaded' },
  queued: { color: 'neutral', label: 'Queued' },
  processing: { color: 'blue', label: 'Processing' },
  analyzing: { color: 'blue', label: 'Analyzing' },
  completed: { color: 'lime', label: 'Ready' },
  failed: { color: 'rose', label: 'Failed' },
}

export function StatusChip({ status, progress }: { status: MatchStatus; progress?: number | null }) {
  const { color, label } = STATUS_CHIP[status]
  const busy = status === 'processing' || status === 'analyzing' || status === 'queued'
  return (
    <Chip color={color}>
      {label}
      {busy && typeof progress === 'number' && progress > 0 ? ` ${Math.round(progress * 100)}%` : ''}
    </Chip>
  )
}

/* ---------------------------------------------------------------------------
 * SegmentedControl — BoardUI solid variant: neutral track, white selected
 * segment with a 2xs shadow. Switching is high-frequency, so only color
 * changes, instantly.
 * ------------------------------------------------------------------------- */

export interface Segment<T extends string> {
  value: T
  label: ReactNode
  disabled?: boolean
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  segments,
  label,
  className,
}: {
  value: T
  onChange: (value: T) => void
  segments: Segment<T>[]
  label: string
  className?: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx('flex gap-0.5 rounded-2lg bg-neutral-100 p-1', className)}
    >
      {segments.map((segment) => {
        const selected = segment.value === value
        return (
          <button
            key={segment.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={segment.disabled}
            onClick={() => onChange(segment.value)}
            className={cx(
              // Track radius 10px = segment radius 6px + 4px padding.
              'inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md border border-transparent px-2.5 py-1 text-body whitespace-nowrap',
              'outline-none focus-visible:ring-2 focus-visible:ring-accent-500',
              'disabled:cursor-not-allowed disabled:opacity-50',
              selected
                ? 'bg-white font-medium text-text-primary shadow-[0_1px_2px_0_rgb(0_0_0/0.06),0_0_0_1px_rgb(0_0_0/0.04)]'
                : 'text-text-secondary hover:text-text-primary',
            )}
          >
            {segment.label}
          </button>
        )
      })}
    </div>
  )
}

/* ---------------------------------------------------------------------------
 * Toggle pill for overlay layers (on/off, high-frequency → instant).
 * ------------------------------------------------------------------------- */

export function TogglePill({
  pressed,
  onChange,
  icon: Icon,
  children,
}: {
  pressed: boolean
  onChange: (pressed: boolean) => void
  icon?: IconComponent
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={() => onChange(!pressed)}
      className={cx(
        'press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border ps-2 pe-2.5 text-sm',
        'outline-none focus-visible:ring-2 focus-visible:ring-accent-500',
        pressed
          ? 'border-accent-200 bg-accent-50 font-medium text-accent-700'
          : 'border-border-default bg-white text-text-secondary hover:border-border-hover hover:text-text-primary',
      )}
    >
      {Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : null}
      {children}
    </button>
  )
}

/* ---------------------------------------------------------------------------
 * Notice — inline alert row.
 * ------------------------------------------------------------------------- */

export function Notice({
  tone,
  icon: Icon,
  children,
}: {
  tone: 'error' | 'warning' | 'info'
  icon: IconComponent
  children: ReactNode
}) {
  const styles = {
    error: 'bg-rose-50 text-rose-800 [&_svg]:text-rose-600',
    warning: 'bg-amber-50 text-amber-900 [&_svg]:text-amber-600',
    info: 'bg-accent-50 text-accent-700 [&_svg]:text-accent-600',
  }[tone]
  return (
    <div
      className={cx('flex items-start gap-2 rounded-2lg px-3 py-2.5 text-body', styles)}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  )
}
