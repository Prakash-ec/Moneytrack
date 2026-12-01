import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Building2,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  Plus,
  RotateCw,
  Search,
  Wifi,
} from 'lucide-react'
import { useRef, useState, type PointerEvent } from 'react'

import { formatINR } from '@/utils/currency'

interface FintechCard3DProps {
  totalPaise: number
  transactionCount: number
  periodLabel: string
  totalBankBalancePaise?: number
  reportedBankBalancePaise?: number | null
  linkedAccountsCount?: number
  reconciled?: boolean
  discrepancyPaise?: number
  incomeTotalPaise?: number
  onAddExpense: () => void
  onAddIncome?: () => void
  onTransfer?: () => void
  onScanReceipt: () => void
  onOpenSearch: () => void
  onManageAccounts?: () => void
}

export function FintechCard3D({
  totalPaise,
  transactionCount,
  periodLabel,
  totalBankBalancePaise,
  reportedBankBalancePaise,
  linkedAccountsCount = 0,
  reconciled = true,
  discrepancyPaise = 0,
  incomeTotalPaise = 0,
  onAddExpense,
  onAddIncome,
  onTransfer,
  onScanReceipt,
  onOpenSearch,
  onManageAccounts,
}: FintechCard3DProps) {
  const sceneRef = useRef<HTMLDivElement | null>(null)
  const [showBalance, setShowBalance] = useState<boolean>(() => {
    if (typeof localStorage === 'undefined') return true
    return localStorage.getItem('moneytrack_show_balance') !== 'false'
  })
  const [activeTab, setActiveTab] = useState<'balance' | 'outflow'>('balance')
  const [flipped, setFlipped] = useState(false)

  const toggleShowBalance = (e: React.MouseEvent) => {
    e.stopPropagation()
    setShowBalance((prev) => {
      const next = !prev
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('moneytrack_show_balance', String(next))
      }
      return next
    })
  }

  const toggleFlip = (e: React.MouseEvent) => {
    e.stopPropagation()
    setFlipped((prev) => {
      const next = !prev
      sceneRef.current?.style.setProperty('--flip', next ? '180deg' : '0deg')
      return next
    })
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return
    }
    const el = sceneRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const nx = (event.clientX - rect.left) / rect.width - 0.5
    const ny = (event.clientY - rect.top) / rect.height - 0.5

    el.dataset.tilting = 'true'
    el.style.setProperty('--rx', `${(-ny * 10).toFixed(2)}deg`)
    el.style.setProperty('--ry', `${(nx * 12).toFixed(2)}deg`)
    el.style.setProperty('--lx', `${Math.max(5, Math.min(95, (nx + 0.5) * 100)).toFixed(1)}%`)
    el.style.setProperty('--ly', `${Math.max(5, Math.min(95, (ny + 0.5) * 100)).toFixed(1)}%`)
  }

  const handlePointerLeave = () => {
    const el = sceneRef.current
    if (!el) return
    el.dataset.tilting = 'false'
    el.style.setProperty('--rx', '0deg')
    el.style.setProperty('--ry', '0deg')
    el.style.setProperty('--lx', '70%')
    el.style.setProperty('--ly', '25%')
  }

  const hasBankBalance = totalBankBalancePaise !== undefined
  const displayAmount =
    activeTab === 'balance' && hasBankBalance ? totalBankBalancePaise : totalPaise

  return (
    <div className="mb-6 w-full">
      <div
        ref={sceneRef}
        data-tilting="false"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="fintech-card3d-scene mx-auto w-full max-w-[540px]"
      >
        <div
          onClick={() =>
            !flipped && hasBankBalance && setActiveTab((t) => (t === 'balance' ? 'outflow' : 'balance'))
          }
          className="fintech-card3d-inner aspect-[1.586/1] min-h-[208px] w-full cursor-pointer select-none"
        >
          {/* Front Face */}
          <div className="fintech-card3d-face card3d-face--front relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[16px] border border-white/15 p-5 shadow-lift">
            <svg
              viewBox="0 0 540 340"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.06]"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="480" cy="300" r="140" stroke="#ffffff" strokeWidth="1.2" />
              <circle cx="480" cy="300" r="200" stroke="#ffffff" strokeWidth="1" />
              <circle cx="480" cy="300" r="260" stroke="#4cc38a" strokeWidth="0.9" />
            </svg>
            <div className="card3d-sheen" aria-hidden="true" />

            <div className="relative z-10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex items-center gap-2">
                  <div className="emv-chip" aria-label="Card chip">
                    <div className="emv-chip-line" />
                    <div className="emv-chip-line horizontal" />
                  </div>
                  <Wifi className="h-4 w-4 rotate-90 text-white/45" strokeWidth={1.6} aria-hidden="true" />
                </div>
                {linkedAccountsCount > 0 ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onManageAccounts?.()
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/10 px-2 py-1 text-[11px] font-medium text-white/90 transition-colors hover:bg-white/15"
                  >
                    <Building2 className="h-3.5 w-3.5 text-white/75" strokeWidth={1.5} aria-hidden="true" />
                    <span>
                      {linkedAccountsCount} {linkedAccountsCount === 1 ? 'account' : 'accounts'}
                    </span>
                  </button>
                ) : null}
              </div>

              <div className="flex items-center gap-1.5">
                {hasBankBalance ? (
                  <div
                    title={
                      reportedBankBalancePaise != null
                        ? `Bank reported: ${formatINR(reportedBankBalancePaise)}`
                        : undefined
                    }
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${
                      reconciled && discrepancyPaise === 0
                        ? 'border-positive-border bg-positive-soft text-positive'
                        : 'border-warning-border bg-warning-soft text-warning'
                    }`}
                  >
                    {reconciled && discrepancyPaise === 0 ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                        <span>Reconciled</span>
                      </>
                    ) : (
                      <span>Δ {formatINR(Math.abs(discrepancyPaise))}</span>
                    )}
                  </div>
                ) : null}

                <button
                  type="button"
                  onClick={toggleShowBalance}
                  title={showBalance ? 'Hide balance' : 'Show balance'}
                  className="flex h-8 w-8 items-center justify-center rounded-md bg-white/10 text-white/80 transition-colors hover:bg-white/15"
                  aria-label={showBalance ? 'Hide balance' : 'Show balance'}
                >
                  {showBalance ? (
                    <Eye className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={toggleFlip}
                  title="Flip card"
                  aria-label="Inspect back of card"
                  className="flex h-8 w-8 items-center justify-center rounded-md bg-white/10 text-white/80 transition-colors hover:bg-white/15"
                >
                  <RotateCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="relative z-10 my-auto py-2">
              <div className="flex items-center justify-between text-[12px] text-white/70">
                <span>
                  {activeTab === 'balance' && hasBankBalance
                    ? 'Consolidated bank balance'
                    : `${periodLabel} outflow`}
                </span>

                {hasBankBalance ? (
                  <div className="flex items-center gap-1 rounded-md border border-white/10 bg-black/30 p-0.5 text-[11px]">
                    <span
                      className={`rounded px-2 py-0.5 ${
                        activeTab === 'balance' ? 'bg-white/20 font-medium text-white' : 'text-white/60'
                      }`}
                    >
                      Balance
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 ${
                        activeTab === 'outflow' ? 'bg-white/20 font-medium text-white' : 'text-white/60'
                      }`}
                    >
                      Outflow
                    </span>
                  </div>
                ) : null}
              </div>

              <div className="mt-1.5 font-display text-[30px] font-medium leading-none tracking-[-0.03em] text-white tabular-nums sm:text-[34px]">
                {showBalance ? formatINR(displayAmount) : '••••••••'}
              </div>

              <div className="mt-3 flex items-center gap-3 text-[12px] tabular-nums">
                <span className="inline-flex items-center gap-1 font-mono text-positive">
                  <ArrowDownLeft className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  <span>{showBalance ? formatINR(incomeTotalPaise) : '••••'}</span>
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-danger">
                  <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  <span>{showBalance ? formatINR(totalPaise) : '••••'}</span>
                </span>
                {transactionCount > 0 ? (
                  <span className="ml-auto hidden font-mono text-[11px] text-white/55 sm:inline">
                    {transactionCount} txns
                  </span>
                ) : null}
              </div>
            </div>

            <div className="relative z-10 flex items-end justify-between border-t border-white/10 pt-2.5">
              <div>
                <div className="font-mono text-[12px] tracking-[0.16em] text-white/75 tabular-nums">
                  •••• •••• •••• 8824
                </div>
                <div className="mt-0.5 text-[11px] text-white/55">Local ledger</div>
              </div>

              <div className="text-right">
                <div className="text-[11px] text-white/55">Currency</div>
                <div className="font-mono text-[12px] font-medium text-white">INR</div>
              </div>
            </div>
          </div>

          {/* Back Face */}
          <div className="fintech-card3d-face--back card3d-face--back flex h-full w-full flex-col justify-between overflow-hidden rounded-[16px] border border-white/15 shadow-lift">
            <div className="card3d-sheen" aria-hidden="true" />
            <div className="relative z-10 mt-5 h-8 w-full border-y border-white/10 bg-[#080809]" />

            <div className="relative z-10 flex flex-1 flex-col justify-between p-5">
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-white/10 bg-white/[0.04] p-3">
                <div>
                  <span className="text-[11px] text-white/55">Reported bank</span>
                  <p className="mt-0.5 font-mono text-[13px] font-medium text-white tabular-nums">
                    {reportedBankBalancePaise != null
                      ? showBalance
                        ? formatINR(reportedBankBalancePaise)
                        : '••••'
                      : 'Not set'}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-white/55">Reconciliation</span>
                  <p
                    className={`mt-0.5 font-mono text-[13px] font-medium tabular-nums ${
                      reconciled && discrepancyPaise === 0 ? 'text-positive' : 'text-warning'
                    }`}
                  >
                    {reconciled && discrepancyPaise === 0
                      ? 'Matched'
                      : `Δ ${formatINR(Math.abs(discrepancyPaise))}`}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-white/10 pt-3">
                <span className="font-mono text-[11px] text-white/55">INT32 PAISE · LOCAL LEDGER</span>
                <button
                  type="button"
                  onClick={toggleFlip}
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-white/15"
                >
                  <RotateCw className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                  <span>Front</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-5 gap-1.5 min-[380px]:gap-2 sm:hidden">
        <button
          type="button"
          onClick={onAddExpense}
          className="flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-lg border border-border bg-surface px-0.5 py-2 text-[10px] font-medium text-text transition-colors touch-manipulation hover:border-border-strong hover:bg-surface-raised min-[380px]:text-[11px]"
        >
          <Plus className="h-4 w-4 text-muted" strokeWidth={1.5} aria-hidden="true" />
          <span>Expense</span>
        </button>

        {onAddIncome ? (
          <button
            type="button"
            onClick={onAddIncome}
            className="flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-lg border border-border bg-surface px-0.5 py-2 text-[10px] font-medium text-text transition-colors touch-manipulation hover:border-border-strong hover:bg-surface-raised min-[380px]:text-[11px]"
          >
            <ArrowDownLeft className="h-4 w-4 text-positive" strokeWidth={1.5} aria-hidden="true" />
            <span>Income</span>
          </button>
        ) : null}

        {onTransfer ? (
          <button
            type="button"
            onClick={onTransfer}
            className="flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-lg border border-border bg-surface px-0.5 py-2 text-[10px] font-medium text-text transition-colors touch-manipulation hover:border-border-strong hover:bg-surface-raised min-[380px]:text-[11px]"
          >
            <ArrowLeftRight className="h-4 w-4 text-muted" strokeWidth={1.5} aria-hidden="true" />
            <span>Transfer</span>
          </button>
        ) : null}

        <button
          type="button"
          onClick={onScanReceipt}
          className="flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-lg border border-border bg-surface px-0.5 py-2 text-[10px] font-medium text-text transition-colors touch-manipulation hover:border-border-strong hover:bg-surface-raised min-[380px]:text-[11px]"
        >
          <Camera className="h-4 w-4 text-muted" strokeWidth={1.5} aria-hidden="true" />
          <span>Scan</span>
        </button>

        <button
          type="button"
          onClick={onOpenSearch}
          className="flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-lg border border-border bg-surface px-0.5 py-2 text-[10px] font-medium text-text transition-colors touch-manipulation hover:border-border-strong hover:bg-surface-raised min-[380px]:text-[11px]"
        >
          <Search className="h-4 w-4 text-muted" strokeWidth={1.5} aria-hidden="true" />
          <span>Search</span>
        </button>
      </div>
    </div>
  )
}
