import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Camera,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Eye,
  EyeOff,
  Plus,
  Receipt,
  Repeat,
  Sparkles,
  Target,
} from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { LedgerCard3D } from '@/components/LedgerCard3D'
import { MakeItRainOverlay, type RainBurstEvent } from '@/components/MakeItRainOverlay'
import { PeriodPicker } from '@/components/PeriodPicker'
import { QuickChipsModal } from '@/components/QuickChipsModal'
import { TransactionRow } from '@/components/TransactionRow'
import { Wallet3D, type Wallet3DHandle, type WalletTransactionImpulse } from '@/components/Wallet3D'
import { Button } from '@/components/ui/Button'
import { Panel, PanelHeader } from '@/components/ui/Panel'
import { EmptyState, ErrorState, PageSkeleton } from '@/components/ui/States'
import {
  AnimatedNumber,
  ScaleProgressBar,
  SPRING_INDICATOR,
  StaggerGroup,
  StaggerItem,
} from '@/components/ui/motion'
import { TrendChart } from '@/components/charts/TrendChart'
import { useExpenseDialog } from '@/components/ExpenseDialogProvider'
import { useApiQuery } from '@/hooks/useApiQuery'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { usePeriod } from '@/hooks/usePeriod'
import { useAuth } from '@/providers/AuthProvider'
import { api } from '@/services/api'
import { cn } from '@/utils/cn'
import { formatINR, formatSignedINR } from '@/utils/currency'
import { formatDate } from '@/utils/dates'
import { formatRangeLabel, rangeLength, suggestedGranularity, type PeriodPreset } from '@/utils/periods'
import { getStoredQuickChips, type QuickExpenseChip } from '@/utils/quickChips'
import { normalizeWalletBalance } from '@/utils/walletBalance'
import { reconcileWalletBalanceTransition } from '@/utils/walletEvents'

const BALANCE_HIDDEN_STORAGE_KEY = 'moneytrack_hide_balance'

function getTimeGreeting(fullName?: string | null): string {
  const hour = new Date().getHours()
  const base = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const firstName = fullName?.trim().split(/\s+/)[0]
  return firstName ? `${base}, ${firstName}` : base
}

class WalletAnimationBoundary extends Component<
  { children: ReactNode; fallbackLabel: string },
  { hasError: boolean }
> {
  state = { hasError: false }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-[212px] w-[280px] items-center justify-center rounded-card border border-border bg-surface p-5 text-center sm:h-[234px] sm:w-[324px]">
          <p className="text-[12px] text-muted">{this.props.fallbackLabel}</p>
        </div>
      )
    }
    return this.props.children
  }
}

function splitPeriodTitle(preset: PeriodPreset, start: string, end: string): { main: string; muted?: string } {
  if (preset === 'month' || preset === 'last_month') {
    const [yearStr, monthStr] = start.split('-')
    const monthName = new Date(Date.UTC(Number(yearStr), Number(monthStr) - 1, 1)).toLocaleDateString('en-IN', {
      month: 'long',
      timeZone: 'UTC',
    })
    return { main: monthName, muted: yearStr }
  }
  if (preset === 'year') {
    return { main: 'Year', muted: start.slice(0, 4) }
  }
  if (preset === 'today') {
    return { main: 'Today', muted: formatDate(start, { day: 'numeric', month: 'short' }) }
  }
  if (preset === 'yesterday') {
    return { main: 'Yesterday', muted: formatDate(start, { day: 'numeric', month: 'short' }) }
  }
  if (preset === 'last_30') {
    return { main: 'Last 30 days', muted: formatDate(end, { day: 'numeric', month: 'short' }) }
  }
  if (preset === 'week') {
    return { main: 'This week', muted: formatRangeLabel({ start, end }) }
  }
  return { main: formatRangeLabel({ start, end }) }
}

export function HomePage() {
  useDocumentTitle('Overview')
  const period = usePeriod()
  const navigate = useNavigate()
  const prefersReduced = Boolean(useReducedMotion())
  const { user } = useAuth()
  const { openCreate, openEdit, openScanReceipt } = useExpenseDialog()
  const { start, end } = period.range
  const granularity = suggestedGranularity(period.range)

  const [quickChips, setQuickChips] = useState<QuickExpenseChip[]>(() => getStoredQuickChips())
  const [isEditChipsOpen, setIsEditChipsOpen] = useState(false)
  const [chartStyle, setChartStyle] = useState<'area' | 'bar'>('area')
  const [balanceHidden, setBalanceHidden] = useState<boolean>(() => {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem(BALANCE_HIDDEN_STORAGE_KEY) === 'true'
    } catch {
      return false
    }
  })

  const walletRef = useRef<Wallet3DHandle | null>(null)
  const [txImpulse, setTxImpulse] = useState<WalletTransactionImpulse | null>(null)
  const [rainBurst, setRainBurst] = useState<RainBurstEvent | null>(null)
  const [rainWalletOpen, setRainWalletOpen] = useState(false)
  const [rainCooldown, setRainCooldown] = useState(false)
  const [rainNotice, setRainNotice] = useState<string | null>(null)
  const rainTimersRef = useRef<number[]>([])

  useEffect(() => {
    const handleChipsUpdate = (event: Event) => {
      const custom = event as CustomEvent<QuickExpenseChip[]>
      setQuickChips(Array.isArray(custom.detail) ? custom.detail : getStoredQuickChips())
    }
    window.addEventListener('moneytrack:quick-chips-changed', handleChipsUpdate)
    return () => window.removeEventListener('moneytrack:quick-chips-changed', handleChipsUpdate)
  }, [])

  const dashboardQuery = useApiQuery(['dashboard', start, end, granularity], () =>
    api.getDashboard({ start_date: start, end_date: end, granularity }),
  )

  const dash = dashboardQuery.data
  const summary = dash?.summary ?? null
  const cashflow = dash?.cashflow ?? null
  const byType = dash?.by_type ?? null
  const trends = dash?.trends ?? null
  const recentExpenses = dash?.recent_expenses ?? []
  const budgetSummary = dash?.budget_summary ?? null

  useEffect(() => {
    const handleSmsChanged = () => dashboardQuery.refetch()
    window.addEventListener('moneytrack:sms-changed', handleSmsChanged)
    return () => window.removeEventListener('moneytrack:sms-changed', handleSmsChanged)
  }, [dashboardQuery.refetch])

  useEffect(() => {
    return () => {
      rainTimersRef.current.forEach((timerId) => window.clearTimeout(timerId))
      rainTimersRef.current = []
    }
  }, [])

  const toggleBalanceVisibility = useCallback(() => {
    setBalanceHidden((prev) => {
      const next = !prev
      try {
        localStorage.setItem(BALANCE_HIDDEN_STORAGE_KEY, next ? 'true' : 'false')
      } catch {
        // ignore storage restrictions
      }
      return next
    })
  }, [])

  const derived = useMemo(() => {
    const accounts = cashflow?.bank_accounts ?? cashflow?.accounts ?? []
    const primaryAccount = accounts.find((a) => a.is_primary) ?? accounts[0]
    const rawBalance = cashflow?.consolidated_balance_paise ?? cashflow?.total_bank_balance_paise
    const balancePaise: number | null =
      typeof rawBalance === 'number' && Number.isFinite(rawBalance) ? Math.trunc(rawBalance) : null
    const balance = balancePaise ?? 0
    const reported = cashflow?.total_reported_balance_paise ?? null
    const discrepancy = reported == null || balancePaise == null ? null : Math.abs(reported - balancePaise)
    const accountCount = accounts.length || cashflow?.account_count || 0
    const days = Math.max(1, rangeLength(period.range))
    const spent = summary?.total_paise ?? 0
    const received = cashflow?.total_income_paise ?? 0
    const net = cashflow?.net_cashflow_paise ?? received - spent
    const transactionCount = summary?.transaction_count ?? 0
    const dailyAverage = Math.round(spent / days)
    const savingsRate =
      received > 0 ? (cashflow?.savings_rate_percent ?? Math.round((net / received) * 100)) : null
    const lastReportedAt = accounts.reduce<string | null>((latest, account) => {
      if (!account.last_reported_at) return latest
      if (!latest || account.last_reported_at > latest) return account.last_reported_at
      return latest
    }, null)
    return {
      accounts,
      primaryAccount,
      balancePaise,
      balance,
      reported,
      discrepancy,
      accountCount,
      days,
      spent,
      received,
      net,
      transactionCount,
      dailyAverage,
      savingsRate,
      lastReportedAt,
      hasActivity: transactionCount > 0 || received > 0,
    }
  }, [cashflow, period.range, summary])

  const walletVisualState = useMemo(
    () =>
      normalizeWalletBalance(derived.balancePaise, {
        isUnavailable: derived.balancePaise === null || Boolean(dashboardQuery.error && !dash),
      }),
    [dash, dashboardQuery.error, derived.balancePaise],
  )

  useEffect(() => {
    const transition = reconcileWalletBalanceTransition({
      userId: user?.id ?? null,
      balancePaise: derived.balancePaise,
    })
    if (!transition.direction) return

    const impulseId = Date.now()
    setTxImpulse({ id: impulseId, direction: transition.direction })
    const clearTimer = window.setTimeout(() => {
      setTxImpulse((current) => (current?.id === impulseId ? null : current))
    }, 950)
    return () => window.clearTimeout(clearTimer)
  }, [derived.balancePaise, user?.id])

  const handleMakeItRain = useCallback(() => {
    if (rainBurst || rainCooldown) return

    setRainCooldown(true)
    setRainWalletOpen(true)

    const origin = walletRef.current?.getPocketOrigin() ?? {
      x: typeof window !== 'undefined' ? window.innerWidth * 0.65 : 640,
      y: typeof window !== 'undefined' ? window.innerHeight * 0.34 : 260,
    }

    if (prefersReduced) {
      setRainNotice('Decorative note sprinkle skipped because reduced motion is enabled.')
    } else {
      setRainNotice(null)
    }

    setRainBurst({
      id: Date.now(),
      originX: origin.x,
      originY: origin.y,
    })

    const closeWalletTimer = window.setTimeout(() => {
      setRainWalletOpen(false)
    }, prefersReduced ? 360 : 720)
    rainTimersRef.current.push(closeWalletTimer)
  }, [prefersReduced, rainBurst, rainCooldown])

  const handleRainComplete = useCallback(() => {
    setRainBurst(null)
    setRainWalletOpen(false)
    const cooldownTimer = window.setTimeout(() => {
      setRainCooldown(false)
    }, 350)
    rainTimersRef.current.push(cooldownTimer)
  }, [])

  if (dashboardQuery.loading && !dash) {
    return (
      <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
        <PageSkeleton />
      </div>
    )
  }

  if (dashboardQuery.error && !dash) {
    return (
      <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <section className="mb-6 grid items-center gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-10">
          <div>
            <p className="text-[13px] font-medium text-primary">{getTimeGreeting(user?.full_name)}</p>
            <h1 className="mt-1 font-display text-[32px] font-medium leading-[1.08] tracking-[-0.03em] text-text sm:text-[42px]">
              Overview
            </h1>
            <div className="mt-5 rounded-card border border-border bg-surface/80 p-4 sm:p-5">
              <span className="text-[12px] font-medium text-muted">Available balance</span>
              <p
                data-testid="hero-balance-value"
                className="mt-2 font-display text-[26px] font-medium leading-none tracking-[-0.025em] text-muted sm:text-[32px]"
              >
                Balance unavailable
              </p>
              <p className="mt-2 text-[12px] text-subtle">
                Could not retrieve authoritative account balances.
              </p>
            </div>
          </div>
          <div className="flex flex-col items-center justify-center">
            <WalletAnimationBoundary fallbackLabel="Wallet visual unavailable — balance data unaffected.">
              <Wallet3D
                ref={walletRef}
                visualState={walletVisualState}
                balancePaise={null}
                balanceHidden={balanceHidden}
              />
            </WalletAnimationBoundary>
          </div>
        </section>
        <ErrorState
          title="Could not load your overview"
          description={dashboardQuery.error.message}
          onRetry={dashboardQuery.refetch}
        />
      </div>
    )
  }

  const comparison = summary?.comparison
  const changePercent = comparison?.change_percent ?? null
  const monthlyBudget = budgetSummary?.budget ?? null
  const budgetPct = Math.min(100, Math.max(0, budgetSummary?.percentage_used ?? 0))
  const recurring = trends?.recurring ?? []
  const titleParts = splitPeriodTitle(period.preset, start, end)
  const greeting = getTimeGreeting(user?.full_name)

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Full-homepage celebratory rupee sprinkle overlay (decorative only) */}
      <MakeItRainOverlay burst={rainBurst} onBurstComplete={handleRainComplete} />

      {/* Overview Top Hero Band with Interactive Balance-Responsive 3D Wallet */}
      <section className="mb-6 grid items-center gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-10">
        <div>
          <p className="text-[13px] font-medium text-primary">{greeting}</p>
          <h1 className="mt-1 font-display text-[32px] font-medium leading-[1.08] tracking-[-0.03em] text-text sm:text-[42px]">
            {titleParts.main}
            {titleParts.muted ? (
              <span className="ml-2.5 text-subtle">{titleParts.muted}</span>
            ) : null}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-muted">
            <span>{formatRangeLabel(period.range)}</span>
            <span className="text-border-strong">·</span>
            <span className="text-subtle">
              {dashboardQuery.isCached && dashboardQuery.refreshing
                ? 'Saved snapshot · Syncing'
                : dashboardQuery.refreshing
                  ? 'Refreshing'
                  : 'Synced'}
            </span>
          </p>

          {/* Authoritative Available Balance + Visibility Control */}
          <div className="mt-5 rounded-card border border-border bg-surface/80 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-medium text-muted">Available balance</span>
              <button
                type="button"
                onClick={toggleBalanceVisibility}
                aria-pressed={balanceHidden}
                aria-label={balanceHidden ? 'Show available balance' : 'Hide available balance'}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-surface-raised px-2.5 text-[11px] font-medium text-muted transition-colors hover:text-text"
              >
                {balanceHidden ? (
                  <>
                    <Eye className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                    <span>Show</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                    <span>Hide</span>
                  </>
                )}
              </button>
            </div>

            <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
              {derived.balancePaise === null ? (
                <p
                  data-testid="hero-balance-value"
                  className="font-display text-[26px] font-medium leading-none tracking-[-0.025em] text-muted sm:text-[32px]"
                >
                  Balance unavailable
                </p>
              ) : balanceHidden ? (
                <p
                  data-testid="hero-balance-value"
                  className="font-mono text-[28px] font-medium leading-none tracking-[0.06em] text-text sm:text-[34px]"
                  aria-label="Available balance hidden"
                >
                  ₹ ••••••
                </p>
              ) : (
                <p
                  data-testid="hero-balance-value"
                  className={cn(
                    'font-display text-[32px] font-medium leading-none tabular-nums tracking-[-0.03em] sm:text-[38px]',
                    derived.balancePaise < 0 ? 'text-danger' : 'text-text',
                  )}
                >
                  <AnimatedNumber value={derived.balancePaise} format={formatINR} />
                </p>
              )}

              {derived.balancePaise !== null && derived.balancePaise < 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-danger-border bg-danger-soft px-2 py-0.5 text-[11px] font-medium text-danger">
                  <CircleAlert className="h-3 w-3" aria-hidden="true" />
                  Negative balance
                </span>
              ) : null}
            </div>

            <p className="mt-2 text-[12px] text-subtle">
              {derived.balancePaise === null
                ? 'Could not retrieve authoritative account balances.'
                : `Across ${derived.accountCount} ${derived.accountCount === 1 ? 'active account' : 'active accounts'} · ${walletVisualState.statusLabel}`}
            </p>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <PeriodPicker
              preset={period.preset}
              range={period.range}
              onPresetChange={period.setPreset}
              onCustomChange={period.setCustomRange}
            />
            <Button
              variant="primary"
              size="sm"
              onClick={() => openCreate()}
              aria-label="Quick add transaction"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Quick add</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={() => openScanReceipt()}>
              <Camera className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              <span>Scan</span>
            </Button>
          </div>
        </div>

        {/* Right Hero Stage: Interactive Balance-Responsive 3D Wallet + Make It Rain */}
        <div className="flex flex-col items-center justify-center">
          <WalletAnimationBoundary fallbackLabel="Wallet visual unavailable — your balance remains accurate.">
            <Wallet3D
              ref={walletRef}
              visualState={walletVisualState}
              balancePaise={derived.balancePaise}
              balanceHidden={balanceHidden}
              transactionImpulse={txImpulse}
              forceOpen={rainWalletOpen}
            />
          </WalletAnimationBoundary>

          <div className="mt-1 flex flex-col items-center gap-2.5 text-center">
            <p className="max-w-xs text-[12px] leading-5 text-muted">
              {walletVisualState.helperText}
            </p>

            <motion.button
              type="button"
              onClick={handleMakeItRain}
              disabled={Boolean(rainBurst) || rainCooldown}
              whileHover={prefersReduced ? undefined : { scale: 1.03, y: -1 }}
              whileTap={prefersReduced ? undefined : { scale: 0.97 }}
              aria-label="Make It Rain — launch decorative rupee note sprinkle across homepage"
              data-testid="make-it-rain-btn"
              className={cn(
                'group relative inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-medium shadow-soft transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-65',
                'bg-[#16845B] text-white hover:bg-[#11694a] dark:bg-[#36B889] dark:text-[#0b1912] dark:hover:bg-[#4cc38a]',
              )}
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/15 font-mono text-[12px] font-bold dark:bg-black/15">
                ₹
              </span>
              <span>Make It Rain</span>
              <Sparkles
                className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-12 group-hover:scale-110"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </motion.button>

            {rainNotice ? (
              <p className="text-[11px] text-subtle" role="status">
                {rainNotice}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {/* Varied Stat Row: Wide Balance + Card Object, Compact Outflow, Compact Inflow */}
      <StaggerGroup className="grid gap-4 lg:grid-cols-12">
        <StaggerItem className="lg:col-span-6">
          <Panel className="flex h-full flex-col justify-between p-5 sm:p-6">
            <div className="flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center sm:gap-6">
              <div className="min-w-0 w-full flex-1">
                <p className="text-[13px] text-muted">Total balance</p>
                <p className="mt-2 truncate font-display text-[32px] font-medium leading-none tabular-nums tracking-[-0.03em] text-text sm:text-[36px]">
                  {derived.balancePaise === null ? (
                    <span className="text-muted">Unavailable</span>
                  ) : balanceHidden ? (
                    '₹ ••••••'
                  ) : (
                    <AnimatedNumber value={derived.balancePaise} format={formatINR} />
                  )}
                </p>
                <p className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[13px]">
                  <span className={derived.net >= 0 ? 'text-positive' : 'text-danger'}>
                    {formatSignedINR(derived.net)}
                  </span>
                  <span className="text-subtle">
                    net in {titleParts.main.toLowerCase()} across {derived.accountCount}{' '}
                    {derived.accountCount === 1 ? 'account' : 'accounts'}
                  </span>
                </p>
              </div>

              <LedgerCard3D
                primaryAccount={derived.primaryAccount}
                accountCount={derived.accountCount}
                reportedPaise={derived.reported}
                discrepancyPaise={derived.discrepancy}
              />
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3.5 text-[12px]">
              <div className="flex min-w-0 items-center gap-2 text-muted">
                {derived.reported == null ? (
                  <>
                    <CircleAlert className="h-3.5 w-3.5 shrink-0 text-warning" strokeWidth={1.5} aria-hidden="true" />
                    <span className="truncate">
                      {derived.accountCount === 0
                        ? 'Add an account to reconcile bank balances'
                        : 'Calculated ledger balance active'}
                    </span>
                  </>
                ) : derived.discrepancy === 0 ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-positive" strokeWidth={1.5} aria-hidden="true" />
                    <span className="truncate">
                      Matched with bank balance
                      {derived.lastReportedAt ? ` on ${formatDate(derived.lastReportedAt.slice(0, 10))}` : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <CircleAlert className="h-3.5 w-3.5 shrink-0 text-warning" strokeWidth={1.5} aria-hidden="true" />
                    <span className="truncate font-mono tabular-nums">
                      {formatINR(derived.discrepancy ?? 0)} variance vs bank statement
                    </span>
                  </>
                )}
              </div>
              <Link
                to={derived.accountCount === 0 ? '/bank-accounts?new=1' : '/bank-accounts'}
                className="inline-flex shrink-0 items-center gap-1 font-medium text-text hover:text-primary"
              >
                <span>{derived.accountCount === 0 ? 'Add account' : 'Accounts'}</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              </Link>
            </div>
          </Panel>
        </StaggerItem>

        <StaggerItem className="lg:col-span-3">
          <Panel className="flex h-full flex-col justify-between p-5 sm:p-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] text-muted">Expenses</p>
                <ArrowUpRight className="h-4 w-4 text-subtle" strokeWidth={1.5} aria-hidden="true" />
              </div>
              <p className="mt-2 truncate font-display text-[30px] font-medium leading-none tabular-nums tracking-[-0.03em] text-text">
                <AnimatedNumber value={derived.spent} format={formatINR} />
              </p>
              <p className="mt-2.5 text-[13px]">
                {changePercent == null ? (
                  <span className="text-subtle">
                    {derived.transactionCount} transaction{derived.transactionCount === 1 ? '' : 's'}
                  </span>
                ) : (
                  <>
                    <span className={comparison?.direction === 'down' ? 'text-positive' : 'text-danger'}>
                      {changePercent > 0 ? '+' : ''}
                      {changePercent.toFixed(1)}%
                    </span>{' '}
                    <span className="text-subtle">vs prior period</span>
                  </>
                )}
              </p>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-border pt-3.5 text-[12px] text-subtle">
              <span>Daily avg</span>
              <span className="font-mono tabular-nums text-text">{formatINR(derived.dailyAverage)}/day</span>
            </div>
          </Panel>
        </StaggerItem>

        <StaggerItem className="lg:col-span-3">
          <Panel className="flex h-full flex-col justify-between p-5 sm:p-6">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] text-muted">Income</p>
                <ArrowDownLeft className="h-4 w-4 text-positive" strokeWidth={1.5} aria-hidden="true" />
              </div>
              <p className="mt-2 truncate font-display text-[30px] font-medium leading-none tabular-nums tracking-[-0.03em] text-text">
                <AnimatedNumber value={derived.received} format={formatINR} />
              </p>
              <p className="mt-2.5 text-[13px]">
                {derived.savingsRate == null ? (
                  <span className="text-subtle">No income recorded</span>
                ) : (
                  <>
                    <span className={derived.savingsRate >= 0 ? 'text-positive' : 'text-danger'}>
                      {derived.savingsRate.toFixed(0)}%
                    </span>{' '}
                    <span className="text-subtle">of income retained</span>
                  </>
                )}
              </p>
            </div>

            <div className="mt-5 flex items-center gap-2 border-t border-border pt-3.5">
              <Link
                to="/transactions?tab=income"
                className="text-[12px] font-medium text-muted transition-colors hover:text-text"
              >
                Add income
              </Link>
              <span className="text-border-strong">·</span>
              <Link
                to="/transactions?tab=transfers"
                className="text-[12px] font-medium text-muted transition-colors hover:text-text"
              >
                Transfer
              </Link>
            </div>
          </Panel>
        </StaggerItem>
      </StaggerGroup>

      {/* Main Chart (8 cols) + Ranked Categories List (4 cols) */}
      {derived.hasActivity ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-12">
          <Panel className="min-w-0 p-5 sm:p-6 lg:col-span-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[13px] text-muted">Spending trend</p>
                <p className="mt-1.5 font-display text-[28px] font-medium leading-none tabular-nums tracking-[-0.025em] text-text sm:text-[32px]">
                  {formatINR(derived.spent)}
                </p>
                <p className="mt-2 text-[13px]">
                  {changePercent != null ? (
                    <>
                      <span className={comparison?.direction === 'down' ? 'text-positive' : 'text-danger'}>
                        {Math.abs(changePercent).toFixed(1)}% {comparison?.direction === 'down' ? '↓' : '↑'}
                      </span>{' '}
                      <span className="text-subtle">vs previous period</span>
                    </>
                  ) : (
                    <span className="text-subtle">
                      {formatRangeLabel(period.range)} · {granularity}
                    </span>
                  )}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg border border-border bg-bg p-0.5" role="group" aria-label="Chart mode">
                  {(['area', 'bar'] as const).map((styleMode) => {
                    const selected = chartStyle === styleMode
                    return (
                      <button
                        key={styleMode}
                        type="button"
                        onClick={() => setChartStyle(styleMode)}
                        aria-pressed={selected}
                        className={cn(
                          'relative rounded-md px-2.5 py-1 text-[12px] transition-colors',
                          selected ? 'font-medium text-text' : 'text-muted hover:text-text',
                        )}
                      >
                        {selected ? (
                          <motion.span
                            layoutId="overview-chart-style"
                            transition={SPRING_INDICATOR}
                            className="absolute inset-0 rounded-md bg-surface-raised shadow-highlight"
                            aria-hidden="true"
                          />
                        ) : null}
                        <span className="relative z-10">
                          {styleMode === 'area' ? 'Curve' : 'Bars'}
                        </span>
                      </button>
                    )
                  })}
                </div>
                <Link
                  to={`/analytics?${period.periodSearch}`}
                  className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-raised px-2.5 py-1.5 text-[12px] font-medium text-muted transition-colors hover:text-text"
                >
                  Reports
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                </Link>
              </div>
            </div>

            <div className="mt-6">
              <TrendChart
                series={trends?.series ?? []}
                granularity={granularity}
                variant={chartStyle}
                height={280}
              />
            </div>
          </Panel>

          <Panel className="min-w-0 lg:col-span-4">
            <PanelHeader
              title="Top categories"
              description="Share of period spend"
              action={
                <Link
                  to={`/analytics?view=breakdown&${period.periodSearch}`}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-muted transition-colors hover:text-text"
                >
                  All
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                </Link>
              }
            />
            <div className="p-5">
              {byType?.items?.length ? (
                <ol className="space-y-4">
                  {byType.items.slice(0, 6).map((item) => (
                    <li key={item.expense_type_id}>
                      <div className="flex items-center justify-between gap-3">
                        <Link
                          to={`/expense-types/${item.expense_type_id}`}
                          className="flex min-w-0 items-center gap-2.5 text-[13px] font-normal text-text transition-colors hover:text-primary"
                        >
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: item.color || 'var(--primary)' }}
                            aria-hidden="true"
                          />
                          <span className="truncate">{item.name}</span>
                        </Link>
                        <span className="shrink-0 font-mono text-[13px] tabular-nums text-muted">
                          {formatINR(item.total_paise)}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-3">
                        <ScaleProgressBar
                          percent={item.share_percent}
                          trackClassName="h-1 flex-1"
                          barColor={item.color || 'var(--primary)'}
                        />
                        <span className="w-9 shrink-0 text-right font-mono text-[11px] tabular-nums text-subtle">
                          {item.share_percent.toFixed(0)}%
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="py-10 text-center text-[13px] text-muted">No categorised spend yet</p>
              )}
            </div>
          </Panel>
        </div>
      ) : (
        <Panel className="mt-4">
          <EmptyState
            icon={Receipt}
            title="Start tracking your finances"
            description="Record your first expense, income or bank account. Amounts remain exact in rupees and paise."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" onClick={() => openCreate()}>
                  <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  Add expense
                </Button>
                <Button variant="secondary" onClick={() => navigate('/transactions?tab=income')}>
                  <ArrowDownLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  Record income
                </Button>
                <Button variant="ghost" onClick={() => navigate('/bank-accounts')}>
                  <Building2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  Add account
                </Button>
              </div>
            }
          />
        </Panel>
      )}

      {/* Recent Transactions + Budget & Quick Add */}
      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <Panel className="min-w-0 lg:col-span-8">
          <PanelHeader
            title="Recent transactions"
            description="Latest recorded expenses"
            action={
              <Link
                to={`/transactions?${period.periodSearch}`}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-muted transition-colors hover:text-text"
              >
                View all
                <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              </Link>
            }
          />
          {recentExpenses.length ? (
            <StaggerGroup staggerSeconds={0.03}>
              {recentExpenses.map((expense) => (
                <StaggerItem key={expense.id}>
                  <TransactionRow expense={expense} onEdit={openEdit} />
                </StaggerItem>
              ))}
            </StaggerGroup>
          ) : (
            <div className="px-5 py-12 text-center">
              <p className="text-[14px] font-medium text-text">No expenses in this period</p>
              <p className="mt-1 text-[13px] text-muted">
                Change the date range above or record a new expense
              </p>
            </div>
          )}
        </Panel>

        <div className="space-y-4 lg:col-span-4">
          <Panel className="p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-muted" strokeWidth={1.5} aria-hidden="true" />
                <span className="text-[14px] font-medium text-text">Monthly budget</span>
              </div>
              <Link
                to="/budgets"
                className="inline-flex items-center gap-1 text-[12px] text-muted transition-colors hover:text-text"
              >
                {monthlyBudget ? 'Manage' : 'Set limit'}
                <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              </Link>
            </div>
            {monthlyBudget ? (
              <div className="mt-4">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-[20px] font-medium tabular-nums text-text">
                    {formatINR(budgetSummary?.spent ?? 0)}
                  </span>
                  <span className="font-mono text-[12px] tabular-nums text-subtle">
                    of {formatINR(monthlyBudget.amount_paise)}
                  </span>
                </div>
                <ScaleProgressBar
                  percent={budgetPct}
                  trackClassName="mt-2.5 h-1.5"
                  barClassName={
                    (budgetSummary?.percentage_used ?? 0) >= 100
                      ? 'bg-danger'
                      : (budgetSummary?.percentage_used ?? 0) >= 80
                        ? 'bg-warning'
                        : 'bg-primary'
                  }
                />
                <p className="mt-2 flex items-center justify-between text-[12px] text-muted">
                  <span>{budgetSummary?.percentage_used?.toFixed(0) ?? 0}% used</span>
                  <span className="font-mono tabular-nums">
                    {budgetSummary?.remaining != null && budgetSummary.remaining >= 0
                      ? `${formatINR(budgetSummary.remaining)} left`
                      : `${formatINR(Math.abs(budgetSummary?.remaining ?? 0))} over`}
                  </span>
                </p>
              </div>
            ) : (
              <p className="mt-2 text-[13px] text-muted">
                No monthly limit set for this period
              </p>
            )}
          </Panel>

          <Panel className="min-w-0">
            <PanelHeader
              title="Quick add"
              description="One tap pre-fills amount"
              action={
                <button
                  type="button"
                  onClick={() => setIsEditChipsOpen(true)}
                  className="text-[12px] font-medium text-muted transition-colors hover:text-text"
                >
                  Edit
                </button>
              }
            />
            <div className="divide-y divide-border">
              {quickChips.slice(0, 4).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() =>
                    openCreate({
                      amount: chip.amount,
                      merchant: chip.merchant,
                      note: chip.note,
                      payment_method: chip.payment_method,
                    })
                  }
                  className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-surface-raised"
                >
                  <span className="min-w-0 truncate text-[13px] font-normal text-text">
                    {chip.label.replace(/^[^\p{L}\p{N}]+/u, '').replace(/\s*₹\d+(?:\.\d+)?\s*$/u, '').trim() || chip.merchant || 'Quick entry'}
                  </span>
                  <span className="shrink-0 font-mono text-[13px] tabular-nums text-muted">
                    {formatINR(
                      Number.isFinite(Number(chip.amount))
                        ? Math.round(Number(chip.amount) * 100)
                        : 0,
                    )}
                  </span>
                </button>
              ))}
            </div>
          </Panel>

          {recurring.length > 0 ? (
            <Panel className="min-w-0">
              <PanelHeader
                title="Recurring"
                description="Detected repeat spend"
                action={<Repeat className="h-4 w-4 text-subtle" strokeWidth={1.5} aria-hidden="true" />}
              />
              <ul className="divide-y divide-border px-5">
                {recurring.slice(0, 3).map((item) => (
                  <li key={item.expense_type_id} className="py-3 text-[13px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-text">{item.name}</span>
                      <span className="shrink-0 font-mono tabular-nums text-muted">
                        {formatINR(item.total_paise)}
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] text-subtle">{item.message}</p>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </div>
      </div>

      <QuickChipsModal
        open={isEditChipsOpen}
        onClose={() => setIsEditChipsOpen(false)}
        onChipsChanged={(updated) => setQuickChips(updated)}
      />
    </div>
  )
}
