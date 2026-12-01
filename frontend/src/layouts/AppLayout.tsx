import {
  ArrowLeftRight,
  Bell,
  Building2,
  Camera,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  Moon,
  MoreHorizontal,
  PieChart,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Tags,
  Target,
  WifiOff,
} from 'lucide-react'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'

import { BrandLogo } from '@/components/BrandLogo'
import { CommandPalette } from '@/components/CommandPalette'
import { useExpenseDialog } from '@/components/ExpenseDialogProvider'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { EASE_OUT, SPRING_INDICATOR, SPRING_SNAP } from '@/components/ui/motion'
import { BackendWakingBanner, OfflineBanner } from '@/components/ui/States'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { useAuth } from '@/providers/AuthProvider'
import { useDataRefresh } from '@/providers/RefreshProvider'
import { useTheme } from '@/providers/ThemeProvider'
import { useToast } from '@/providers/ToastProvider'
import { api } from '@/services/api'
import { startKeepAliveService } from '@/services/keepAlive'
import { flushOfflineQueue, getOfflineQueue } from '@/services/offlineQueue'
import { SmsPlugin } from '@/services/sms'
import { Capacitor } from '@capacitor/core'
import { cn } from '@/utils/cn'

interface NavItem {
  to: string
  label: string
  icon: typeof LayoutDashboard
  end?: boolean
  count?: number
}

function SidebarBrand({ onScan }: { onScan: () => void }) {
  const navigate = useNavigate()
  return (
    <div className="flex items-center justify-between gap-2 px-1">
      <button
        type="button"
        onClick={() => navigate('/')}
        className="flex min-w-0 items-center gap-2.5 rounded-lg py-1 text-left focus-visible:outline-none"
        aria-label="MoneyTrack home"
      >
        <BrandLogo variant="icon" size={24} />
        <span className="truncate font-display text-[16px] font-medium leading-none tracking-[-0.02em] text-text">
          MoneyTrack
        </span>
      </button>
      <button
        type="button"
        onClick={onScan}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface hover:text-text"
        aria-label="Scan receipt"
        title="Scan receipt"
      >
        <Camera className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
      </button>
    </div>
  )
}

function NavSection({
  label,
  items,
}: {
  label: string
  items: NavItem[]
}) {
  return (
    <div>
      <p className="mb-2 px-3 text-[12px] font-normal text-subtle">{label}</p>
      <div className="space-y-1">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                'relative flex h-9 items-center gap-2.5 rounded-lg border px-3 text-[14px] transition-colors active:scale-[0.99]',
                isActive
                  ? 'border-transparent font-medium text-text'
                  : 'border-transparent font-normal text-muted hover:bg-surface hover:text-text',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive ? (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={SPRING_INDICATOR}
                    className="pointer-events-none absolute inset-0 rounded-lg border border-border bg-surface-raised shadow-highlight"
                    aria-hidden="true"
                  />
                ) : null}
                <span className="relative z-10 flex w-4 shrink-0 items-center justify-center">
                  <item.icon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                </span>
                <span className="relative z-10 flex-1 truncate">{item.label}</span>
                {item.count !== undefined && item.count > 0 ? (
                  <span className="relative z-10 font-mono text-[12px] tabular-nums text-subtle">
                    {item.count > 99 ? '99+' : item.count}
                  </span>
                ) : null}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </div>
  )
}

function Sidebar({
  smsCount,
  unreadCount,
  onOpenSearch,
}: {
  smsCount: number
  unreadCount: number
  onOpenSearch: () => void
}) {
  const { user, logout } = useAuth()
  const { openScanReceipt } = useExpenseDialog()

  const primaryNav: NavItem[] = [
    { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
    { to: '/budgets', label: 'Budgets', icon: Target },
    { to: '/analytics', label: 'Reports', icon: PieChart },
    { to: '/bank-accounts', label: 'Accounts', icon: Building2 },
  ]

  const secondaryNav: NavItem[] = [
    { to: '/expense-types', label: 'Categories', icon: Tags },
    { to: '/sms-review', label: 'SMS review', icon: MessageSquareText, count: smsCount },
    { to: '/security', label: 'Security', icon: ShieldCheck },
    { to: '/notifications', label: 'Notifications', icon: Bell, count: unreadCount },
    { to: '/settings', label: 'Settings', icon: Settings },
  ]

  const handleLogout = () => {
    const pending = getOfflineQueue(user?.id).length
    if (
      pending > 0 &&
      !window.confirm(
        `You have ${pending} unsynchronised transaction${pending === 1 ? '' : 's'} saved on this device. They stay tied to your account and sync when you sign back in.\n\nSign out now?`,
      )
    ) {
      return
    }
    logout()
  }

  const initials = (user?.full_name || user?.email || 'MT')
    .split(/[\s@]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')

  return (
    <aside
      className="fixed inset-y-0 left-0 z-30 hidden w-[256px] flex-col border-r border-border bg-sidebar px-4 pb-4 pt-5 lg:flex"
      aria-label="Sidebar"
    >
      <SidebarBrand onScan={() => openScanReceipt()} />

      <button
        type="button"
        onClick={onOpenSearch}
        className="mt-4 flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 text-[13px] text-muted transition-colors hover:border-border-strong hover:text-text"
        aria-label="Search transactions and commands"
      >
        <span className="flex items-center gap-2">
          <Search className="h-4 w-4 text-subtle" strokeWidth={1.5} aria-hidden="true" />
          <span>Search</span>
        </span>
        <span className="flex items-center gap-1">
          <kbd className="flex h-5 min-w-5 items-center justify-center rounded border border-border bg-surface-raised px-1 font-mono text-[11px] text-subtle">
            ⌘
          </kbd>
          <kbd className="flex h-5 min-w-5 items-center justify-center rounded border border-border bg-surface-raised px-1 font-mono text-[11px] text-subtle">
            K
          </kbd>
        </span>
      </button>

      <LayoutGroup id="sidebar-nav">
        <nav className="mt-6 flex flex-1 flex-col gap-6 overflow-y-auto" aria-label="Main navigation">
          <NavSection label="Navigation" items={primaryNav} />
          <NavSection label="Ledger" items={secondaryNav} />
        </nav>
      </LayoutGroup>

      <div className="mt-4 border-t border-border pt-4">
        <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-surface-raised font-mono text-[11px] font-medium text-muted">
            {initials || 'MT'}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium leading-tight text-text">
              {user?.full_name || 'Your account'}
            </span>
            <span className="block truncate text-[11px] text-subtle">{user?.email}</span>
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-danger-soft hover:text-danger"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  )
}

const ALL_NAV_META: Array<{ to: string; label: string; icon: typeof LayoutDashboard; end?: boolean }> = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/expenses', label: 'Expenses', icon: ArrowLeftRight },
  { to: '/income', label: 'Income', icon: ArrowLeftRight },
  { to: '/transfers', label: 'Transfers', icon: ArrowLeftRight },
  { to: '/budgets', label: 'Budgets', icon: Target },
  { to: '/analytics', label: 'Reports', icon: PieChart },
  { to: '/breakdown', label: 'Breakdown', icon: PieChart },
  { to: '/trends', label: 'Trends', icon: PieChart },
  { to: '/weekly-report', label: 'Weekly report', icon: PieChart },
  { to: '/bank-accounts', label: 'Accounts', icon: Building2 },
  { to: '/expense-types', label: 'Categories', icon: Tags },
  { to: '/sms-review', label: 'SMS review', icon: MessageSquareText },
  { to: '/security', label: 'Security', icon: ShieldCheck },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/scanner', label: 'Scan receipt', icon: Camera },
]

function Topbar({
  onOpenSearch,
  unreadCount,
  smsCount,
}: {
  onOpenSearch: () => void
  unreadCount: number
  smsCount: number
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const online = useOnlineStatus()
  const { theme, setTheme, resolvedTheme } = useTheme()
  const { openCreate } = useExpenseDialog()

  const current =
    ALL_NAV_META.find((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
    ) ?? ALL_NAV_META[0]

  const toggleTheme = () => {
    if (theme === 'system') setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')
    else setTheme(theme === 'dark' ? 'light' : 'dark')
  }

  return (
    <header className="sticky top-0 z-20 flex min-h-[56px] select-none items-center justify-between gap-2 border-b border-border bg-bg pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:px-6 lg:h-[56px] lg:px-8 lg:py-0">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex min-h-[40px] items-center gap-2 rounded-lg pr-1 touch-manipulation lg:min-h-0 lg:hidden"
          aria-label="MoneyTrack home"
        >
          <BrandLogo variant="icon" size={22} />
          <span className="font-display text-[15px] font-medium tracking-[-0.02em] text-text">
            MoneyTrack
          </span>
        </button>

        <div className="hidden min-w-0 items-center gap-2 lg:flex">
          <current.icon className="h-4 w-4 text-muted" strokeWidth={1.5} aria-hidden="true" />
          <span className="truncate text-[13px] font-medium text-text">{current.label}</span>
        </div>

        <span className="truncate text-[13px] text-muted lg:hidden">{current.label}</span>
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <button
          type="button"
          onClick={onOpenSearch}
          className="flex h-10 w-10 items-center justify-center rounded-md text-muted transition-colors touch-manipulation hover:bg-surface-raised hover:text-text lg:hidden"
          aria-label="Search"
        >
          <Search className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        </button>

        {!online ? (
          <span className="hidden items-center gap-1.5 rounded-md border border-warning-border bg-warning-soft px-2 py-1 text-[12px] text-warning sm:inline-flex">
            <WifiOff className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            Offline
          </span>
        ) : null}

        {smsCount > 0 ? (
          <Link
            to="/sms-review"
            className="relative flex h-10 w-10 items-center justify-center rounded-md text-muted transition-colors touch-manipulation hover:bg-surface-raised hover:text-text lg:h-8 lg:w-8"
            aria-label={`${smsCount} payments awaiting review`}
            title={`${smsCount} payments awaiting review`}
          >
            <MessageSquareText className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-primary lg:right-1.5 lg:top-1.5" />
          </Link>
        ) : null}

        <Link
          to="/notifications"
          className="relative flex h-10 w-10 items-center justify-center rounded-md text-muted transition-colors touch-manipulation hover:bg-surface-raised hover:text-text lg:h-8 lg:w-8"
          aria-label="Notifications"
          title="Notifications"
        >
          <Bell className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          {unreadCount > 0 ? (
            <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-danger lg:right-1.5 lg:top-1.5" />
          ) : null}
        </Link>

        <button
          type="button"
          onClick={toggleTheme}
          className="flex h-10 w-10 items-center justify-center rounded-md text-muted transition-colors touch-manipulation hover:bg-surface-raised hover:text-text active:scale-95 lg:h-8 lg:w-8"
          aria-label="Toggle colour theme"
          title="Toggle colour theme"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={resolvedTheme}
              initial={{ opacity: 0, rotate: -20, scale: 0.8 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: 20, scale: 0.8 }}
              transition={{ duration: 0.14, ease: EASE_OUT }}
              className="flex items-center justify-center"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              )}
            </motion.span>
          </AnimatePresence>
        </button>

        <Button
          variant="primary"
          size="sm"
          onClick={() => openCreate()}
          className="hidden sm:inline-flex"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Add expense</span>
        </Button>
      </div>
    </header>
  )
}

function MobileNav({
  smsCount,
  unreadCount,
  onMore,
  moreActive,
}: {
  smsCount: number
  unreadCount: number
  onMore: () => void
  moreActive: boolean
}) {
  const { openCreate } = useExpenseDialog()
  const itemClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'relative flex h-full flex-col items-center justify-center gap-1 text-[11px] transition-colors',
      isActive ? 'font-medium text-text' : 'font-normal text-muted',
    )

  return (
    <LayoutGroup id="mobile-nav">
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid min-h-[calc(62px+env(safe-area-inset-bottom))] select-none grid-cols-5 border-t border-border bg-sidebar pb-[env(safe-area-inset-bottom)] pl-[max(0.25rem,env(safe-area-inset-left))] pr-[max(0.25rem,env(safe-area-inset-right))] touch-manipulation lg:hidden"
        aria-label="Mobile navigation"
      >
        <NavLink to="/" end className={itemClass}>
          {({ isActive }) => (
            <>
              {isActive ? (
                <motion.span
                  layoutId="mobile-nav-indicator"
                  transition={SPRING_INDICATOR}
                  className="absolute top-0 h-[2px] w-7 rounded-full bg-primary"
                  aria-hidden="true"
                />
              ) : null}
              <LayoutDashboard className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden="true" />
              <span>Overview</span>
            </>
          )}
        </NavLink>
        <NavLink to="/transactions" className={itemClass}>
          {({ isActive }) => (
            <>
              {isActive ? (
                <motion.span
                  layoutId="mobile-nav-indicator"
                  transition={SPRING_INDICATOR}
                  className="absolute top-0 h-[2px] w-7 rounded-full bg-primary"
                  aria-hidden="true"
                />
              ) : null}
              <ArrowLeftRight className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden="true" />
              <span>Ledger</span>
            </>
          )}
        </NavLink>

        <div className="relative flex items-center justify-center">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            transition={SPRING_SNAP}
            onClick={() => openCreate()}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] shadow-lift transition-colors"
            aria-label="Add expense"
          >
            <Plus className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          </motion.button>
        </div>

        <NavLink to="/budgets" className={itemClass}>
          {({ isActive }) => (
            <>
              {isActive ? (
                <motion.span
                  layoutId="mobile-nav-indicator"
                  transition={SPRING_INDICATOR}
                  className="absolute top-0 h-[2px] w-7 rounded-full bg-primary"
                  aria-hidden="true"
                />
              ) : null}
              <Target className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden="true" />
              <span>Budgets</span>
            </>
          )}
        </NavLink>

        <button
          type="button"
          onClick={onMore}
          className={cn(
            'relative flex h-full flex-col items-center justify-center gap-1 text-[11px] transition-colors active:scale-95',
            moreActive ? 'font-medium text-text' : 'font-normal text-muted',
          )}
        >
          {moreActive ? (
            <motion.span
              layoutId="mobile-nav-indicator"
              transition={SPRING_INDICATOR}
              className="absolute top-0 h-[2px] w-7 rounded-full bg-primary"
              aria-hidden="true"
            />
          ) : null}
          <span className="relative">
            <MoreHorizontal className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden="true" />
            {smsCount > 0 || unreadCount > 0 ? (
              <span className="absolute -right-1.5 -top-1 h-1.5 w-1.5 rounded-full bg-danger" aria-hidden="true" />
            ) : null}
          </span>
          <span>More</span>
        </button>
      </nav>
    </LayoutGroup>
  )
}

export function AppLayout() {
  const online = useOnlineStatus()
  const location = useLocation()
  const navigate = useNavigate()
  const { invalidate } = useDataRefresh()
  const { showToast } = useToast()
  const { user } = useAuth()
  const [offlineCount, setOfflineCount] = useState(() => getOfflineQueue(user?.id).length)
  const [syncingOffline, setSyncingOffline] = useState(false)
  const [smsCount, setSmsCount] = useState(0)
  const [unreadCount, setUnreadCount] = useState(0)
  const [commandOpen, setCommandOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)

  const moreActive = [
    '/income',
    '/transfers',
    '/breakdown',
    '/expense-types',
    '/trends',
    '/security',
    '/sms-review',
    '/notifications',
    '/settings',
  ].some((path) => location.pathname.startsWith(path))

  const checkNotifications = useCallback(async () => {
    if (!online || !user) return
    try {
      const res = await api.getNotifications(true)
      setUnreadCount(res.unread_count)
    } catch {
      /* offline */
    }
  }, [online, user])

  useEffect(() => {
    void checkNotifications()
    const handleNotificationsChanged = () => void checkNotifications()
    window.addEventListener('moneytrack:notifications-changed', handleNotificationsChanged)
    return () => {
      window.removeEventListener('moneytrack:notifications-changed', handleNotificationsChanged)
    }
  }, [checkNotifications])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen((open) => !open)
      } else if (
        event.key === '/' &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes((event.target as HTMLElement)?.tagName)
      ) {
        event.preventDefault()
        setCommandOpen(true)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const checkPendingSms = useCallback(async () => {
    try {
      const res = await SmsPlugin.getPendingTransactions()
      setSmsCount(
        res.items.filter(
          (item) => item.status === 'PENDING_REVIEW' || item.status === 'READY_TO_SYNC',
        ).length,
      )
    } catch {
      /* web or plugin unavailable */
    }
  }, [])

  useEffect(() => {
    void checkPendingSms()
    const timer = Capacitor.isNativePlatform()
      ? setInterval(() => void checkPendingSms(), 30000)
      : null
    window.addEventListener('moneytrack:sms-changed', checkPendingSms)
    return () => {
      if (timer) clearInterval(timer)
      window.removeEventListener('moneytrack:sms-changed', checkPendingSms)
    }
  }, [checkPendingSms])

  useEffect(() => {
    const handleQueueChange = () => setOfflineCount(getOfflineQueue(user?.id).length)
    setOfflineCount(getOfflineQueue(user?.id).length)
    window.addEventListener('moneytrack:offline-queue-changed', handleQueueChange)
    return () => window.removeEventListener('moneytrack:offline-queue-changed', handleQueueChange)
  }, [user?.id])

  const handleSyncOffline = useCallback(async () => {
    setSyncingOffline(true)
    try {
      const res = await flushOfflineQueue(user?.id)
      setOfflineCount(getOfflineQueue(user?.id).length)
      if (res.synced > 0) {
        showToast({
          title: 'Offline transactions synced',
          description: `Saved ${res.synced} transaction${res.synced === 1 ? '' : 's'} to your ledger.`,
        })
        invalidate()
      }
    } catch {
      showToast({
        title: 'Sync failed',
        description: 'Your transactions remain saved on this device.',
        variant: 'error',
      })
    } finally {
      setSyncingOffline(false)
    }
  }, [user?.id, showToast, invalidate])

  const autoSyncedOnOnlineRef = useRef(false)
  useEffect(() => {
    if (!online || offlineCount === 0) {
      autoSyncedOnOnlineRef.current = false
      return
    }
    if (!autoSyncedOnOnlineRef.current && !syncingOffline) {
      autoSyncedOnOnlineRef.current = true
      void handleSyncOffline()
    }
  }, [online, offlineCount, syncingOffline, handleSyncOffline])

  useEffect(() => {
    const stop = startKeepAliveService()
    return () => stop()
  }, [])

  return (
    <div className="min-h-dvh bg-bg text-text">
      <div className="pointer-events-none fixed left-1/2 top-3 z-[100] flex -translate-x-1/2 flex-col items-center gap-2">
        <BackendWakingBanner />
        <OfflineBanner />
      </div>

      <a
        href="#main-content"
        className="sr-only z-[100] rounded-lg bg-[var(--btn-primary-bg)] px-3 py-2 text-[var(--btn-primary-text)] focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>

      <Sidebar
        smsCount={smsCount}
        unreadCount={unreadCount}
        onOpenSearch={() => setCommandOpen(true)}
      />

      <div className="lg:pl-[256px]">
        <Topbar onOpenSearch={() => setCommandOpen(true)} unreadCount={unreadCount} smsCount={smsCount} />

        {!online ? (
          <div className="flex items-center justify-center gap-2 border-b border-warning-border bg-warning-soft px-4 py-2 text-[12px] text-warning">
            <WifiOff className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            Offline. New transactions are saved on this device and sync automatically.
          </div>
        ) : null}

        {offlineCount > 0 ? (
          <div className="flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-2 text-[12px] text-text sm:px-6 lg:px-8">
            <span className="flex min-w-0 items-center gap-2">
              <RefreshCw
                className={cn('h-3.5 w-3.5 shrink-0 text-primary', syncingOffline && 'animate-spin')}
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span className="truncate text-muted">
                <span className="font-mono tabular-nums text-text">{offlineCount}</span> transaction
                {offlineCount === 1 ? '' : 's'} waiting to sync
              </span>
            </span>
            <button
              type="button"
              disabled={syncingOffline || !online}
              onClick={() => void handleSyncOffline()}
              className="shrink-0 rounded-md border border-border bg-surface-raised px-2.5 py-1 text-[12px] font-medium text-text disabled:opacity-50"
            >
              {syncingOffline ? 'Syncing…' : 'Sync now'}
            </button>
          </div>
        ) : null}

        {smsCount > 0 && location.pathname !== '/sms-review' ? (
          <div className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-2.5 text-[13px] sm:mx-6 lg:mx-8">
            <span className="truncate text-muted">
              <span className="font-mono font-medium tabular-nums text-text">{smsCount}</span> detected payment
              {smsCount === 1 ? '' : 's'} awaiting review
            </span>
            <Link to="/sms-review" className="shrink-0 font-medium text-primary hover:underline">
              Review
            </Link>
          </div>
        ) : null}

        <main
          id="main-content"
          className="pb-[calc(80px+env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] lg:pb-0 lg:pl-0 lg:pr-0"
        >
          <Outlet />
        </main>
      </div>

      <MobileNav
        smsCount={smsCount}
        unreadCount={unreadCount}
        onMore={() => setMoreOpen(true)}
        moreActive={moreActive}
      />

      <Modal
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="More"
        description="All MoneyTrack tools and preferences"
        size="md"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
            {[
              { to: '/analytics', label: 'Reports', description: 'Spending and trends', icon: PieChart },
              { to: '/bank-accounts', label: 'Accounts', description: 'Banks and balances', icon: Building2 },
              { to: '/expense-types', label: 'Categories', description: 'Expense and income types', icon: Tags },
              { to: '/sms-review', label: 'SMS review', description: 'Pending SMS items', icon: MessageSquareText },
              { to: '/security', label: 'Security', description: 'Payment safety', icon: ShieldCheck },
              { to: '/notifications', label: 'Notifications', description: 'Alerts and rules', icon: Bell },
              { to: '/settings', label: 'Settings', description: 'Backups and account', icon: Settings },
            ].map((item) => (
              <button
                key={item.to}
                type="button"
                onClick={() => {
                  setMoreOpen(false)
                  navigate(item.to)
                }}
                className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3 text-left transition-colors hover:bg-surface-raised"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-raised text-muted">
                  <item.icon className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-medium text-text">{item.label}</span>
                  <span className="block truncate text-[11px] text-muted">{item.description}</span>
                </span>
              </button>
            ))}
          </div>
          <p className="text-center text-[11px] text-subtle">
            SMS review items stay pending until you confirm them
          </p>
        </div>
      </Modal>

      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  )
}
