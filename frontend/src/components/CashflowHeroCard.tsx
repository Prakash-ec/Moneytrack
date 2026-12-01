import {
  ArrowDownLeft,
  ArrowLeftRight,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  Plus,
  Scale,
} from 'lucide-react'
import { useState } from 'react'

import { formatINR, formatSignedINR } from '@/utils/currency'

export interface CashflowHeroCardProps {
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
  onManageAccounts?: () => void
}

export function CashflowHeroCard({
  totalPaise,
  transactionCount,
  periodLabel,
  totalBankBalancePaise = 0,
  reportedBankBalancePaise,
  linkedAccountsCount = 0,
  reconciled = true,
  discrepancyPaise = 0,
  incomeTotalPaise = 0,
  onAddExpense,
  onAddIncome,
  onTransfer,
  onScanReceipt,
  onManageAccounts,
}: CashflowHeroCardProps) {
  const [showBalance, setShowBalance] = useState<boolean>(() => {
    if (typeof localStorage === 'undefined') return true
    return localStorage.getItem('moneytrack_show_balance') !== 'false'
  })

  const toggleShowBalance = () => {
    setShowBalance((prev) => {
      const next = !prev
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('moneytrack_show_balance', String(next))
      }
      return next
    })
  }

  const netCashflowPaise = incomeTotalPaise - totalPaise
  const isNetPositive = netCashflowPaise >= 0
  const displayBalance =
    totalBankBalancePaise > 0
      ? totalBankBalancePaise
      : (reportedBankBalancePaise ?? totalBankBalancePaise)

  return (
    <div className="card flex flex-col justify-between border border-border p-5 sm:p-6">
      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-[13px] text-muted">Total available balance</span>
            <button
              type="button"
              onClick={toggleShowBalance}
              className="p-1 text-muted transition-colors hover:text-text"
              title={showBalance ? 'Hide balance' : 'Show balance'}
              aria-label={showBalance ? 'Hide balance' : 'Show balance'}
            >
              {showBalance ? (
                <EyeOff className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <Eye className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-2">
            {linkedAccountsCount > 0 ? (
              reconciled ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-positive-border bg-positive-soft px-2 py-0.5 text-[12px] font-medium text-positive">
                  <CheckCircle2 className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                  <span>Reconciled</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-md border border-warning-border bg-warning-soft px-2 py-0.5 text-[12px] font-medium text-warning">
                  <Scale className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                  <span className="font-mono tabular-nums">
                    Variance: {formatINR(discrepancyPaise)}
                  </span>
                </span>
              )
            ) : null}
          </div>
        </div>

        <div className="mb-1 flex min-w-0 items-baseline justify-between gap-2">
          <div className="truncate font-display text-[30px] font-medium tracking-[-0.025em] text-text tabular-nums sm:text-[34px]">
            {showBalance ? formatINR(displayBalance) : '••••••••'}
          </div>
          {linkedAccountsCount > 0 && onManageAccounts ? (
            <button
              type="button"
              onClick={onManageAccounts}
              className="flex items-center gap-1 text-[12px] font-medium text-primary hover:underline"
            >
              <span>
                {linkedAccountsCount} {linkedAccountsCount === 1 ? 'account' : 'accounts'}
              </span>
            </button>
          ) : null}
        </div>

        {!reconciled && reportedBankBalancePaise != null && showBalance ? (
          <div className="mb-3 flex items-center gap-1.5 text-[12px] text-muted">
            <span>Verified bank balance:</span>
            <span className="font-mono font-medium text-text tabular-nums">
              {formatINR(reportedBankBalancePaise)}
            </span>
          </div>
        ) : (
          <div className="mb-3" />
        )}

        <div className="mb-2 flex items-center justify-between text-[12px] text-muted">
          <span>
            {periodLabel} ({transactionCount} {transactionCount === 1 ? 'transaction' : 'transactions'})
          </span>
          {reportedBankBalancePaise != null ? (
            <span className="font-mono text-[12px] tabular-nums">
              SMS: {formatINR(reportedBankBalancePaise)}
            </span>
          ) : null}
        </div>

        <div className="mb-5 grid grid-cols-3 gap-3 rounded-lg border border-border bg-surface-raised p-3">
          <div>
            <div className="text-[12px] text-muted">Inflow</div>
            <div className="mt-1 font-mono text-[13px] font-medium text-positive tabular-nums sm:text-[14px]">
              {showBalance ? `+${formatINR(incomeTotalPaise)}` : '••••'}
            </div>
          </div>

          <div>
            <div className="text-[12px] text-muted">Outflow</div>
            <div className="mt-1 font-mono text-[13px] font-medium text-danger tabular-nums sm:text-[14px]">
              {showBalance ? `-${formatINR(totalPaise)}` : '••••'}
            </div>
          </div>

          <div>
            <div className="text-[12px] text-muted">Net cashflow</div>
            <div
              className={`mt-1 font-mono text-[13px] font-medium tabular-nums sm:text-[14px] ${
                isNetPositive ? 'text-positive' : 'text-danger'
              }`}
            >
              {showBalance ? formatSignedINR(netCashflowPaise) : '••••'}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 border-t border-border pt-3 sm:grid-cols-4">
        <button
          type="button"
          onClick={onAddExpense}
          className="button button-primary button-sm flex w-full items-center justify-center gap-1.5 font-medium"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Expense</span>
        </button>

        {onAddIncome ? (
          <button
            type="button"
            onClick={onAddIncome}
            className="button button-secondary button-sm flex w-full items-center justify-center gap-1.5 font-medium"
          >
            <ArrowDownLeft className="h-3.5 w-3.5 text-positive" strokeWidth={1.5} aria-hidden="true" />
            <span>Income</span>
          </button>
        ) : null}

        {onTransfer ? (
          <button
            type="button"
            onClick={onTransfer}
            className="button button-secondary button-sm flex w-full items-center justify-center gap-1.5 font-medium"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>Transfer</span>
          </button>
        ) : null}

        <button
          type="button"
          onClick={onScanReceipt}
          className="button button-secondary button-sm flex w-full items-center justify-center gap-1.5 font-medium"
        >
          <Camera className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          <span>Scan</span>
        </button>
      </div>
    </div>
  )
}
