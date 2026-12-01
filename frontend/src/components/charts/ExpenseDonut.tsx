import { useReducedMotion } from 'motion/react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'

import type { TypeBreakdown } from '@/types/api'
import { formatINR, formatINRCompact, formatPercent } from '@/utils/currency'

interface DonutDatum {
  name: string
  value: number
  color: string
  share: number
  typeId?: number
}

function DonutTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: Array<{ payload: DonutDatum }>
}) {
  if (!active || !payload?.length) return null
  const item = payload[0].payload
  return (
    <div className="rounded-lg border border-border-strong bg-surface-raised px-3 py-2 shadow-lift">
      <p className="flex items-center gap-2 text-[12px] font-medium text-text">
        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
        {item.name}
      </p>
      <p className="mt-1 font-mono text-[14px] font-medium tabular-nums text-text">
        {formatINR(item.value)}
      </p>
      <p className="font-mono text-[11px] text-muted">{formatPercent(item.share)}% of spend</p>
    </div>
  )
}

export interface ExpenseDonutProps {
  items: TypeBreakdown[]
  totalPaise: number
  onSelect?: (typeId: number) => void
  showLegend?: boolean
}

export function ExpenseDonut({
  items,
  totalPaise,
  onSelect,
  showLegend = true,
}: ExpenseDonutProps) {
  const prefersReduced = useReducedMotion()
  const visible = items.slice(0, 5)
  const remaining = items.slice(5)
  const data: DonutDatum[] = visible.map((item) => ({
    name: item.name,
    value: item.total_paise,
    color: item.color || 'var(--chart-1)',
    share: item.share_percent,
    typeId: item.expense_type_id,
  }))

  if (remaining.length) {
    const remainingTotal = remaining.reduce((sum, item) => sum + item.total_paise, 0)
    data.push({
      name: `Other (${remaining.length})`,
      value: remainingTotal,
      color: 'var(--muted-2)',
      share: totalPaise > 0 ? (remainingTotal * 100) / totalPaise : 0,
    })
  }

  return (
    <div className="flex flex-col items-center justify-center gap-6 py-2 sm:flex-row">
      <div
        className="relative h-[160px] w-[160px] shrink-0"
        role="img"
        aria-label="Donut chart of spending by expense type"
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius="66%"
              outerRadius="88%"
              paddingAngle={data.length > 1 ? 2 : 0}
              stroke="none"
              isAnimationActive={!prefersReduced}
              animationDuration={340}
              animationEasing="ease-out"
            >
              {data.map((entry) => (
                <Cell
                  key={entry.name}
                  fill={entry.color}
                  className={entry.typeId && onSelect ? 'cursor-pointer outline-none' : undefined}
                  onClick={() => entry.typeId && onSelect?.(entry.typeId)}
                />
              ))}
            </Pie>
            <Tooltip content={<DonutTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <strong className="font-mono text-[14px] font-medium tabular-nums text-text">
            {formatINRCompact(totalPaise)}
          </strong>
          <span className="text-[11px] text-subtle">Total</span>
        </div>
      </div>

      {showLegend && data.length > 0 && (
        <div className="grid w-full max-w-[220px] gap-2.5">
          {data.map((entry) => (
            <div
              key={entry.name}
              className="grid cursor-pointer grid-cols-[8px_1fr_auto] items-center gap-2 text-[12px] transition-opacity hover:opacity-80"
              onClick={() => entry.typeId && onSelect?.(entry.typeId)}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              <span className="truncate text-text">{entry.name}</span>
              <strong className="font-mono font-medium tabular-nums text-muted">
                {formatINRCompact(entry.value)}
              </strong>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
