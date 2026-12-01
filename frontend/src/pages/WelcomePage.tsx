import {
  ArrowRight,
  BellRing,
  Command,
  Landmark,
  LayoutDashboard,
  Lock,
  Moon,
  ReceiptText,
  Repeat,
  Search,
  ShieldCheck,
  Sun,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { BrandLogo } from '@/components/BrandLogo'
import { LedgerGlyphVisual } from '@/components/LedgerGlyphVisual'
import { Button } from '@/components/ui/Button'
import { WELCOME_STORAGE_KEY } from '@/constants/branding'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useAuth } from '@/providers/AuthProvider'
import { useTheme } from '@/providers/ThemeProvider'

export { WELCOME_STORAGE_KEY }

const PRINCIPLES = [
  {
    index: '01',
    title: 'Exact to the paise',
    body: 'Every amount is stored as an integer. No rounding drift, no floating-point guesses.',
  },
  {
    index: '02',
    title: 'Nothing posts by itself',
    body: 'An unclear bank SMS stays in review until you confirm its direction and amount.',
  },
  {
    index: '03',
    title: 'Scoped to your account',
    body: 'Ledger reads and writes are isolated per user and queued safely when offline.',
  },
]

const FEATURES = [
  {
    icon: ReceiptText,
    title: 'A ledger you can explain',
    body: 'Record expenses, income, and transfers alongside their source evidence. Correct entries without erasing history.',
  },
  {
    icon: BellRing,
    title: 'Bank SMS, reviewed',
    body: 'The Android companion surfaces incoming payment messages as candidates. You decide what enters the ledger.',
  },
  {
    icon: Landmark,
    title: 'Balances that reconcile',
    body: 'Compare your calculated balance against the last reported bank snapshot and surface any discrepancy.',
  },
]

function DashboardPreviewFrame() {
  return (
    <div
      className="mx-auto mt-12 w-full max-w-6xl overflow-hidden rounded-t-[14px] border border-b-0 border-border bg-bg"
      aria-label="Ledger overview preview"
    >
      <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr]">
        {/* Mini sidebar rail */}
        <aside className="hidden border-r border-border bg-sidebar p-3.5 sm:flex sm:flex-col sm:gap-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-[13px] font-medium text-text">
              <BrandLogo variant="icon" size={16} />
              MoneyTrack
            </span>
          </div>
          <div className="flex h-8 items-center justify-between rounded-lg border border-border bg-bg px-2.5 text-[12px] text-muted-2">
            <span className="flex items-center gap-1.5">
              <Search className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
              Search
            </span>
            <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-muted-2">
              <Command className="h-2.5 w-2.5" aria-hidden="true" />K
            </span>
          </div>
          <div className="space-y-1 pt-1">
            <p className="px-2 pb-1 text-[11px] font-medium text-muted-2">Navigation</p>
            <div className="flex h-8 items-center gap-2 rounded-lg border border-border bg-surface-raised px-2.5 text-[12px] font-medium text-text shadow-highlight">
              <LayoutDashboard className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              Overview
            </div>
            <div className="flex h-8 items-center justify-between rounded-lg px-2.5 text-[12px] text-muted">
              <span className="flex items-center gap-2">
                <BellRing className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                SMS review
              </span>
              <span className="font-mono text-[11px] text-muted-2">3</span>
            </div>
            <div className="flex h-8 items-center gap-2 rounded-lg px-2.5 text-[12px] text-muted">
              <ReceiptText className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              Transactions
            </div>
            <div className="flex h-8 items-center gap-2 rounded-lg px-2.5 text-[12px] text-muted">
              <Repeat className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              Transfers
            </div>
          </div>
        </aside>

        {/* Mini Overview canvas */}
        <div className="bg-bg p-5 sm:p-6">
          <div className="flex items-center justify-between border-b border-border pb-4">
            <div className="font-display text-[22px] font-medium tracking-[-0.025em]">
              <span className="text-text">November</span>{' '}
              <span className="text-muted-2">2026</span>
            </div>
            <span className="inline-flex h-7 items-center rounded-md bg-[var(--btn-primary-bg)] px-2.5 text-[11px] font-medium text-[var(--btn-primary-text)]">
              Add expense
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12">
            {/* Balance + matte card sample */}
            <div className="flex items-center justify-between gap-4 rounded-card border border-border bg-surface p-4 md:col-span-6">
              <div>
                <p className="text-[12px] text-muted">Sample balance</p>
                <p className="mt-1.5 font-mono text-[24px] font-medium leading-none tracking-[-0.03em] text-text tabular-nums">
                  ₹1,48,210
                </p>
                <p className="mt-2 font-mono text-[11px] text-positive">
                  Reconciled · HDFC •• 4821
                </p>
              </div>
              <div className="hidden shrink-0 sm:block" style={{ perspective: '700px' }}>
                <div className="relative h-20 w-32" style={{ transformStyle: 'preserve-3d' }}>
                  <div
                    className="absolute inset-0 rounded-[10px] border border-white/10 bg-[#1a1a1d]"
                    style={{ transform: 'translate3d(8px, -7px, -14px) rotateZ(4deg)' }}
                  />
                  <div
                    className="relative flex h-full w-full flex-col justify-between rounded-[10px] border border-white/20 bg-gradient-to-br from-[#2e2e33] via-[#1c1c1e] to-[#111113] p-2.5 shadow-lift"
                    style={{ transform: 'rotateX(7deg) rotateY(-13deg)' }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="h-3.5 w-5 rounded-[3px] border border-white/25 bg-gradient-to-br from-zinc-200 to-zinc-400" />
                      <BrandLogo variant="icon" size={11} className="text-white/80" />
                    </div>
                    <span className="font-mono text-[10px] tracking-widest text-white/80">
                      •••• 4821
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-card border border-border bg-surface p-4 md:col-span-3">
              <p className="text-[12px] text-muted">Monthly expenses</p>
              <p className="mt-1.5 font-mono text-[20px] font-medium leading-none tracking-[-0.03em] text-text tabular-nums">
                ₹24,860
              </p>
              <p className="mt-2 font-mono text-[11px] text-muted">4.2% vs last month</p>
            </div>

            <div className="rounded-card border border-border bg-surface p-4 md:col-span-3">
              <p className="text-[12px] text-muted">Monthly income</p>
              <p className="mt-1.5 font-mono text-[20px] font-medium leading-none tracking-[-0.03em] text-text tabular-nums">
                ₹96,500
              </p>
              <p className="mt-2 font-mono text-[11px] text-positive">Primary + 1 transfer</p>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between rounded-card border border-border bg-surface px-4 py-3 text-[11px] text-muted">
            <span className="flex items-center gap-1.5">
              <Lock className="h-3 w-3 text-muted-2" strokeWidth={1.5} aria-hidden="true" />
              Preview layout only — your actual figures load privately after sign-in.
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

export function WelcomePage() {
  useDocumentTitle('MoneyTrack — Personal Finance Ledger')
  const navigate = useNavigate()
  const { resolvedTheme, setTheme } = useTheme()
  const { isAuthenticated } = useAuth()

  const enter = (target: string) => {
    try {
      localStorage.setItem(WELCOME_STORAGE_KEY, 'true')
    } catch {
      /* storage may be unavailable; the route guard falls back to welcome */
    }
    navigate(target)
  }

  const primaryTarget = isAuthenticated ? '/' : '/login?mode=register'
  const primaryLabel = isAuthenticated ? 'Open your ledger' : 'Create account'

  return (
    <div className="flex min-h-dvh flex-col bg-bg text-text pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      {/* Top navigation */}
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault()
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className="flex items-center gap-2.5 text-text"
          >
            <BrandLogo variant="icon" size={22} />
            <span className="font-display text-[15px] font-medium tracking-[-0.02em]">
              MoneyTrack
            </span>
          </a>

          <nav className="hidden items-center gap-6 md:flex" aria-label="Landing sections">
            <a
              href="#principles"
              className="text-[13px] font-medium text-muted transition-colors hover:text-text"
            >
              Invariants
            </a>
            <a
              href="#capabilities"
              className="text-[13px] font-medium text-muted transition-colors hover:text-text"
            >
              Capabilities
            </a>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-raised hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            )}
          </button>

          {!isAuthenticated ? (
            <button
              type="button"
              onClick={() => enter('/login')}
              className="h-8 rounded-lg px-3 text-[13px] font-medium text-muted transition-colors hover:bg-surface-raised hover:text-text"
            >
              Log in
            </button>
          ) : null}

          <Button size="sm" onClick={() => enter(primaryTarget)}>
            {isAuthenticated ? 'Open ledger' : 'Get started'}
          </Button>
        </div>
      </header>

      {/* Hero + Glyph Visual + Rising Preview */}
      <main id="top" className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 sm:px-6 sm:pt-12">
        <section className="grid items-center gap-8 lg:grid-cols-[0.95fr_1.15fr] lg:gap-10">
          <div className="min-w-0">
            <h1 className="max-w-lg font-display text-[38px] font-medium leading-[1.04] tracking-[-0.035em] text-text sm:text-[52px]">
              Track every rupee, down to the paise
            </h1>

            <p className="mt-5 max-w-md text-[15px] leading-[1.6] text-muted sm:text-[16px]">
              MoneyTrack records expenses, income, and transfers in one exact ledger. Bank SMS
              alerts wait for confirmation before posting.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-2.5">
              <Button size="lg" onClick={() => enter(primaryTarget)}>
                {primaryLabel}
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              </Button>
              {!isAuthenticated ? (
                <Button variant="secondary" size="lg" onClick={() => enter('/login')}>
                  Sign in
                </Button>
              ) : (
                <Button variant="secondary" size="lg" onClick={() => enter('/transactions')}>
                  View transactions
                </Button>
              )}
            </div>
          </div>

          <div className="min-w-0">
            <LedgerGlyphVisual />
          </div>
        </section>

        {/* Preview frame anchored cleanly to the bottom of the hero band */}
        <DashboardPreviewFrame />

        {/* Ledger Principles */}
        <section
          id="principles"
          className="border-t border-border pt-14 sm:pt-18"
          aria-labelledby="principles-heading"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <h2
              id="principles-heading"
              className="font-display text-[22px] font-medium tracking-[-0.025em] text-text sm:text-[26px]"
            >
              How the ledger behaves
            </h2>
            <p className="text-[13px] text-muted">
              Three invariants that govern every number on screen
            </p>
          </div>

          <div className="mt-6 grid divide-y divide-border overflow-hidden rounded-card border border-border bg-surface sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {PRINCIPLES.map((principle) => (
              <div key={principle.index} className="p-5 sm:p-6">
                <span className="font-mono text-[11px] font-medium text-muted-2">
                  {principle.index}
                </span>
                <h3 className="mt-3 text-[15px] font-medium text-text">{principle.title}</h3>
                <p className="mt-1.5 text-[13px] leading-[1.55] text-muted">{principle.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Capabilities */}
        <section
          id="capabilities"
          className="py-14 sm:py-20"
          aria-labelledby="capabilities-heading"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <h2
              id="capabilities-heading"
              className="font-display text-[22px] font-medium tracking-[-0.025em] text-text sm:text-[26px]"
            >
              What you can do with it
            </h2>
            <p className="text-[13px] text-muted">Built for daily entries and clean reconciliation</p>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="rounded-card border border-border bg-surface p-5 sm:p-6"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface-raised text-primary">
                  <feature.icon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-[15px] font-medium leading-snug text-text">
                  {feature.title}
                </h3>
                <p className="mt-1.5 text-[13px] leading-[1.55] text-muted">{feature.body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-5 text-[12px] text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>&copy; {new Date().getFullYear()} MoneyTrack</span>
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            Your ledger is scoped to your account
          </span>
        </div>
      </footer>
    </div>
  )
}
