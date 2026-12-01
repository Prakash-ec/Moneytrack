import { motion, useReducedMotion } from 'motion/react'
import { useId, type ReactNode } from 'react'

import { SPRING_INDICATOR } from '@/components/ui/motion'
import { cn } from '@/utils/cn'

interface SegmentOption<T extends string> {
  value: T
  label: ReactNode
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  size = 'md',
  className,
}: {
  value: T
  options: Array<SegmentOption<T>>
  onChange: (value: T) => void
  ariaLabel: string
  size?: 'sm' | 'md'
  className?: string
}) {
  const pillId = useId()
  const prefersReduced = useReducedMotion()

  return (
    <div
      className={cn(
        'inline-flex w-full rounded-2xl border border-line bg-elevated p-1 sm:w-auto',
        className,
      )}
      role="group"
      aria-label={ariaLabel}
    >
      {options.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={selected}
            className={cn(
              'relative flex-1 rounded-lg font-medium transition-colors sm:flex-none',
              size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-sm',
              selected ? 'text-ink' : 'text-muted hover:text-ink',
            )}
          >
            {selected ? (
              <motion.span
                layoutId={prefersReduced ? undefined : `segment-pill-${pillId}`}
                transition={SPRING_INDICATOR}
                className="absolute inset-0 rounded-lg bg-surface shadow-soft"
                aria-hidden="true"
              />
            ) : null}
            <span className="relative z-10">{option.label}</span>
          </button>
        )
      })}
    </div>
  )
}
