import { useReducedMotion } from 'motion/react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import type { TypeBreakdown } from '@/types/api'
import { formatINR, formatINRCompact, formatPercent } from '@/utils/currency'

interface BarDatum {
  id: number
  name: string
  shortName: string
  total: number
  share: number
  color: string
}

function BarTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: Array<{ payload: BarDatum }>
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
        {formatINR(item.total)}
      </p>
      <p className="font-mono text-[11px] text-muted">{formatPercent(item.share)}% of spend</p>
    </div>
  )
}

export function TypeBarChart({
  items,
  onSelect,
}: {
  items: TypeBreakdown[]
  onSelect?: (typeId: number) => void
}) {
  const prefersReduced = useReducedMotion()
  const data: BarDatum[] = items.slice(0, 8).map((item) => ({
    id: item.expense_type_id,
    name: item.name,
    shortName: item.name.length > 16 ? `${item.name.slice(0, 15)}…` : item.name,
    total: item.total_paise,
    share: item.share_percent,
    color: item.color,
  }))
  const height = Math.max(230, data.length * 44 + 48)

  return (
    <div
      style={{ height }}
      className="w-full"
      role="img"
      aria-label="Bar chart comparing spending by expense type"
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 12, left: 0, bottom: 4 }}
          barCategoryGap={10}
        >
          <CartesianGrid horizontal={false} stroke="var(--chart-grid)" strokeDasharray="3 5" />
          <XAxis
            type="number"
            tickLine={false}
            axisLine={false}
            tick={{ fill: 'var(--muted-2)', fontSize: 11, fontFamily: 'var(--font-mono)' }}
            tickFormatter={(value: number) => formatINRCompact(value)}
          />
          <YAxis
            type="category"
            dataKey="shortName"
            width={108}
            tickLine={false}
            axisLine={false}
            tick={{ fill: 'var(--muted)', fontSize: 12 }}
          />
          <Tooltip cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }} content={<BarTooltip />} />
          <Bar
            dataKey="total"
            radius={[0, 4, 4, 0]}
            maxBarSize={24}
            isAnimationActive={!prefersReduced}
            animationDuration={340}
            animationEasing="ease-out"
            onClick={(entry) => {
              const datum = entry as unknown as BarDatum
              if (datum?.id) onSelect?.(datum.id)
            }}
          >
            {data.map((entry, idx) => (
              <Cell
                key={entry.id}
                fill={idx === 0 ? 'var(--primary)' : entry.color}
                className={onSelect ? 'cursor-pointer' : undefined}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
