import { Minus, Plus, TrendingDown, TrendingUp } from 'lucide-react'

import { formatINR, formatPercent } from '@/utils/currency'
import { cn } from '@/utils/cn'
import type { Direction } from '@/types/api'

export function ComparisonBadge({
  direction,
  changePercent,
  changePaise,
  showAmount = false,
  withContext = false,
  onDark = false,
  className,
}: {
  direction: Direction
  changePercent: number | null
  changePaise: number
  showAmount?: boolean
  withContext?: boolean
  onDark?: boolean
  className?: string
}) {
  const Icon =
    direction === 'up'
      ? TrendingUp
      : direction === 'down'
        ? TrendingDown
        : direction === 'new'
          ? Plus
          : Minus

  let label: string
  if (direction === 'new') label = 'New activity'
  else if (direction === 'none') label = 'No prior spending'
  else if (direction === 'flat') label = 'No change'
  else if (changePercent !== null) label = `${formatPercent(Math.abs(changePercent))}%`
  else label = formatINR(Math.abs(changePaise))

  const tone = onDark
    ? {
        up: 'border-border bg-surface-raised text-warning',
        down: 'border-border bg-surface-raised text-positive',
        flat: 'border-border bg-surface-raised text-muted',
        new: 'border-border bg-surface-raised text-text',
        none: 'border-border bg-surface-raised text-subtle',
      }[direction]
    : {
        up: 'border-warning-border bg-warning-soft text-warning',
        down: 'border-positive-border bg-positive-soft text-positive',
        flat: 'border-border bg-surface-raised text-muted',
        new: 'border-primary-border bg-primary-soft text-primary',
        none: 'border-border bg-surface-raised text-subtle',
      }[direction]

  return (
    <span
      className={cn(
        'inline-flex flex-wrap items-center gap-1.5 rounded-md border px-2 py-0.5 text-[12px] font-medium tabular-nums',
        tone,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />
      <span>{label}</span>
      {showAmount && changePercent !== null && direction !== 'flat' ? (
        <span className="font-mono font-normal opacity-80">
          ({changePaise > 0 ? '+' : ''}
          {formatINR(changePaise)})
        </span>
      ) : null}
      {withContext ? <span className="font-normal opacity-80">vs previous period</span> : null}
    </span>
  )
}
