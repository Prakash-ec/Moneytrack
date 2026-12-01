import { useReducedMotion } from 'motion/react'
import { useId } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import type { Granularity, TrendPoint } from '@/types/api'
import { formatINR, formatINRCompact } from '@/utils/currency'
import { formatDateShort, formatMonth } from '@/utils/dates'

const AXIS_COLOR = 'var(--muted-2)'
const GRID_COLOR = 'var(--chart-grid)'
const ACCENT = 'var(--primary)'
const NEUTRAL_BAR = 'var(--surface-raised)'

interface ChartDatum {
  date: string
  label: string
  total: number
  count: number
}

function TrendTooltip({
  active,
  payload,
  granularity,
}: {
  active?: boolean
  payload?: Array<{ payload: ChartDatum }>
  granularity: Granularity
}) {
  if (!active || !payload?.length || !payload[0]?.payload) return null
  const item = payload[0].payload
  const label =
    granularity === 'monthly'
      ? formatMonth(item.date)
      : granularity === 'weekly'
        ? `Week of ${formatDateShort(item.date)}`
        : formatDateShort(item.date)

  return (
    <div className="rounded-lg border border-border-strong bg-surface-raised px-3 py-2 shadow-lift">
      <p className="font-mono text-[11px] text-muted">{label}</p>
      <p className="mt-1 font-mono text-[15px] font-medium tabular-nums text-text">
        {formatINR(item.total)}
      </p>
      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted">
        <span className="h-1.5 w-1.5 rounded-full bg-primary" />
        <span>
          {item.count} {item.count === 1 ? 'transaction' : 'transactions'}
        </span>
      </div>
    </div>
  )
}

export interface TrendChartProps {
  series: TrendPoint[]
  granularity: Granularity
  height?: number
  variant?: 'area' | 'bar'
}

export function TrendChart({
  series = [],
  granularity,
  height = 280,
  variant = 'area',
}: TrendChartProps) {
  const gradId = useId().replace(/:/g, '')
  const prefersReduced = useReducedMotion()
  const data: ChartDatum[] = (series || []).map((point) => ({
    date: point.date,
    label:
      granularity === 'monthly' ? formatMonth(point.date) : formatDateShort(point.date),
    total: point.total_paise || 0,
    count: point.transaction_count || 0,
  }))

  const maxTotal = Math.max(...data.map((d) => d.total), 0)
  const yDomain: [number, number | string] = maxTotal === 0 ? [0, 50000] : [0, 'auto']
  const peakIndex = data.reduce(
    (bestIdx, item, idx, arr) => (item.total > (arr[bestIdx]?.total ?? -1) ? idx : bestIdx),
    0,
  )

  if (data.length === 0) {
    return (
      <div
        style={{ height }}
        className="flex w-full flex-col items-center justify-center rounded-xl border border-dashed border-border bg-bg p-6 text-center"
      >
        <p className="text-[14px] font-medium text-text">No timeline data recorded</p>
        <p className="mt-1 text-[12px] text-muted">
          Transactions in this period plot automatically here
        </p>
      </div>
    )
  }

  const commonAxis = (
    <>
      <CartesianGrid vertical={false} stroke={GRID_COLOR} strokeDasharray="3 5" />
      <XAxis
        dataKey="label"
        tickLine={false}
        axisLine={{ stroke: GRID_COLOR }}
        minTickGap={32}
        interval="preserveStartEnd"
        tick={{ fill: AXIS_COLOR, fontSize: 11, fontFamily: 'var(--font-mono)' }}
        dy={8}
      />
      <YAxis
        tickLine={false}
        axisLine={false}
        domain={yDomain}
        width={56}
        tick={{ fill: AXIS_COLOR, fontSize: 11, fontFamily: 'var(--font-mono)' }}
        tickFormatter={(value: number) => (value === 0 ? '0' : formatINRCompact(value))}
      />
      <Tooltip
        cursor={{ stroke: 'var(--border-strong)', strokeWidth: 1, fill: 'rgba(255,255,255,0.03)' }}
        content={<TrendTooltip granularity={granularity} />}
      />
    </>
  )

  return (
    <div
      style={{ height, minHeight: height }}
      className="relative w-full min-w-0 select-none"
      role="img"
      aria-label="Spending trend chart"
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={100} minHeight={height}>
        {variant === 'bar' ? (
          <BarChart data={data} margin={{ top: 12, right: 8, left: -4, bottom: 4 }}>
            {commonAxis}
            <Bar
              dataKey="total"
              name="Outflow"
              radius={[4, 4, 0, 0]}
              maxBarSize={32}
              isAnimationActive={!prefersReduced}
              animationDuration={320}
              animationEasing="ease-out"
            >
              {data.map((entry, idx) => (
                <Cell
                  key={entry.date}
                  fill={idx === peakIndex && entry.total > 0 ? ACCENT : NEUTRAL_BAR}
                  stroke={idx === peakIndex && entry.total > 0 ? ACCENT : 'var(--border-strong)'}
                  strokeWidth={1}
                />
              ))}
            </Bar>
          </BarChart>
        ) : (
          <AreaChart data={data} margin={{ top: 12, right: 8, left: -4, bottom: 4 }}>
            <defs>
              <linearGradient id={`area-${gradId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={ACCENT} stopOpacity={0.18} />
                <stop offset="100%" stopColor={ACCENT} stopOpacity={0.01} />
              </linearGradient>
            </defs>
            {commonAxis}
            <Area
              type="monotone"
              dataKey="total"
              name="Outflow"
              stroke={ACCENT}
              strokeWidth={2}
              fill={`url(#area-${gradId})`}
              activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--surface)', fill: ACCENT }}
              isAnimationActive={!prefersReduced}
              animationDuration={340}
              animationEasing="ease-out"
            />
          </AreaChart>
        )}
      </ResponsiveContainer>
    </div>
  )
}
