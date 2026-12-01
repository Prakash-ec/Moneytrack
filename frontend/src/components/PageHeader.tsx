import type { ReactNode } from 'react'

import { cn } from '@/utils/cn'

export interface PageHeaderProps {
  title: string
  description?: ReactNode
  eyebrow?: string
  actions?: ReactNode
  action?: ReactNode
  className?: string
}

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  action,
  className,
}: PageHeaderProps) {
  const effectiveAction = actions ?? action

  return (
    <header
      className={cn(
        'mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between',
        className,
      )}
    >
      <div className="min-w-0">
        {eyebrow ? (
          <p className="text-[12px] font-normal leading-none text-subtle">{eyebrow}</p>
        ) : null}
        <h1 className="mt-1 font-display text-[28px] font-medium leading-[1.15] tracking-[-0.025em] text-text sm:text-[32px]">
          {title}
        </h1>
        {description ? (
          <div className="mt-1.5 text-[13px] leading-5 text-muted">{description}</div>
        ) : null}
      </div>
      {effectiveAction ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{effectiveAction}</div>
      ) : null}
    </header>
  )
}
