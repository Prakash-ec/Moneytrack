import { Capacitor } from '@capacitor/core'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Edit3,
  History,
  Inbox,
  MessageSquare,
  Phone,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'

import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/States'
import { Field, Input, Select } from '@/components/ui/FormControls'
import { Modal } from '@/components/ui/Modal'
import { TypeSelectSheet } from '@/components/TypeSelectSheet'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useToast } from '@/providers/ToastProvider'
import { api } from '@/services/api'
import { SmsPlugin, type PendingTransaction, type SmsSettings } from '@/services/sms'
import type { ExpenseType } from '@/types/api'
import { parseRupeesToPaise } from '@/utils/currency'
import { formatDate } from '@/utils/dates'
import {
  isCreditItem,
  isDirectionAmbiguous,
  resolveEffectiveDirection,
  type SmsDirectionChoice,
} from '@/utils/smsDirection'

export { isCreditItem, isDirectionAmbiguous, resolveEffectiveDirection, type SmsDirectionChoice }

function CardSkeleton() {
  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
      <div className="h-4 w-24 rounded-lg bg-[var(--surface-muted)]" aria-hidden />
      <div className="mt-4 h-8 w-40 rounded-lg bg-[var(--surface-muted)]" aria-hidden />
      <div className="mt-3 h-3 w-32 rounded-lg bg-[var(--surface-muted)]" aria-hidden />
    </div>
  )
}

export function SmsReviewPage() {
  useDocumentTitle('SMS review')
  const { showToast } = useToast()
  const isNative = Capacitor.isNativePlatform()

  const [items, setItems] = useState<PendingTransaction[]>([])
  const [loading, setLoading] = useState(false)
  const [settings, setSettings] = useState<SmsSettings | null>(null)
  const [settingsLoading, setSettingsLoading] = useState(false)
  const [editing, setEditing] = useState<PendingTransaction | null>(null)
  const [editFields, setEditFields] = useState<{
    amount: string
    merchant: string
    date: string
    note: string
    category: string
    direction: SmsDirectionChoice | ''
  } | null>(null)
  const [directionOverrides, setDirectionOverrides] = useState<Record<string, SmsDirectionChoice>>({})
  const [rejectConfirm, setRejectConfirm] = useState<{ id: string } | null>(null)
  const [expenseTypes, setExpenseTypes] = useState<ExpenseType[]>([])
  const [importModalOpen, setImportModalOpen] = useState(false)
  const [importDays, setImportDays] = useState(30)
  const [importing, setImporting] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const typesResult = await api
        .listExpenseTypes({ archived: 'exclude', page_size: 200 })
        .catch(() => ({ items: [] }))
      setExpenseTypes(typesResult.items)

      if (Capacitor.isNativePlatform()) {
        const [pending, settingsResult] = await Promise.all([
          SmsPlugin.getPendingTransactions(),
          SmsPlugin.getSettings(),
        ])
        setItems(pending.items)
        setSettings(settingsResult)
      }
    } catch (error) {
      showToast({
        title: 'Could not load SMS transactions',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    void load()
  }, [load])

  const handleSync = useCallback(async () => {
    setLoading(true)
    try {
      await SmsPlugin.syncNow()
      await load()
      window.dispatchEvent(new CustomEvent('moneytrack:sms-changed'))
      showToast({
        title: 'Synced',
        description: 'Pending SMS transactions were sent to the backend.',
      })
    } catch (error) {
      showToast({
        title: 'Sync failed',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setLoading(false)
    }
  }, [load, showToast])

  const handleConfirm = useCallback(
    async (id: string) => {
      const targetItem = items.find((i) => i.id === id)
      const effectiveDir = targetItem
        ? resolveEffectiveDirection(targetItem, directionOverrides[id])
        : 'DEBIT'
      if (targetItem && effectiveDir === 'UNKNOWN') {
        showToast({
          title: 'Select Income or Expense',
          description: 'Please choose whether this ambiguous SMS is Income or Expense before confirming.',
          variant: 'error',
        })
        return
      }
      setLoading(true)
      try {
        if (isNative) {
          const explicitOverride =
            directionOverrides[id] ?? (targetItem && isDirectionAmbiguous(targetItem) && effectiveDir !== 'UNKNOWN' ? effectiveDir : undefined)
          await SmsPlugin.confirmTransaction({ id, direction: explicitOverride })
          await SmsPlugin.syncNow()
          await load()
        } else {
          if (targetItem && !targetItem.id.startsWith('sim-') && targetItem.amount) {
            const paise = parseRupeesToPaise(targetItem.amount)
            if (!paise || paise <= 0) {
              throw new Error('Enter a valid positive amount before confirming.')
            }
            const explicitDirection =
              effectiveDir === 'CREDIT' || effectiveDir === 'DEBIT' ? effectiveDir : 'UNKNOWN'

            await api.ingestSms(
              {
                amount_paise: paise,
                direction: explicitDirection,
                reference: targetItem.reference,
                transaction_date: targetItem.date,
                merchant_or_payer: targetItem.merchant,
                suggested_category: targetItem.category,
                account_suffix: targetItem.accountSuffix,
                bank_name: targetItem.bankName,
                available_balance_paise: targetItem.availableBalancePaise,
                note: targetItem.note,
              },
              targetItem.id,
            )
          }
        }
        const isCredit = effectiveDir === 'CREDIT'
        setItems((current) => current.filter((item) => item.id !== id))
        setDirectionOverrides((prev) => {
          if (!(id in prev)) return prev
          const next = { ...prev }
          delete next[id]
          return next
        })
        showToast({
          title: isCredit ? 'Income confirmed' : 'Transaction confirmed',
          description: isCredit
            ? 'Transaction recorded and added to your income.'
            : 'Transaction recorded and added to your expenses.',
        })
        window.dispatchEvent(new CustomEvent('moneytrack:sms-changed'))
      } catch (error) {
        showToast({
          title: 'Could not confirm transaction',
          description: error instanceof Error ? error.message : 'Please try again.',
          variant: 'error',
        })
      } finally {
        setLoading(false)
      }
    },
    [directionOverrides, isNative, items, load, showToast],
  )

  const handleRejectConfirm = (id: string) => setRejectConfirm({ id })

  const handleReject = useCallback(async () => {
    if (!rejectConfirm) return
    setLoading(true)
    try {
      await SmsPlugin.dismissTransaction({ id: rejectConfirm.id })
      setItems((current) => current.filter((item) => item.id !== rejectConfirm.id))
      setRejectConfirm(null)
      showToast({ title: 'Dismissed', description: 'SMS transaction was removed from review.' })
    } catch (error) {
      showToast({
        title: 'Could not dismiss',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setLoading(false)
    }
  }, [rejectConfirm, showToast])

  const handleToggleAutomation = useCallback(async () => {
    setSettingsLoading(true)
    try {
      const current = settings?.smsAutomationEnabled ?? false
      const nextEnabled = !current
      if (nextEnabled) {
        try {
          await SmsPlugin.requestPermissions()
        } catch {
          // ignore
        }
      }
      await SmsPlugin.setAutomationEnabled({ enabled: nextEnabled })
      setSettings((prev) => ({
        smsAutomationEnabled: nextEnabled,
        backendUrl: prev?.backendUrl ?? '',
        notificationsEnabled: prev?.notificationsEnabled ?? true,
      }))
      showToast({
        title: nextEnabled ? 'Automation enabled' : 'Automation disabled',
        description: nextEnabled
          ? 'New SMS transactions will be queued for review automatically.'
          : 'New SMS transactions will no longer be captured automatically.',
      })
      await load()
    } catch (error) {
      showToast({
        title: 'Could not update setting',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setSettingsLoading(false)
    }
  }, [settings, load, showToast])

  const startEdit = useCallback(
    (item: PendingTransaction) => {
      const resolved = resolveEffectiveDirection(item, directionOverrides[item.id])
      setEditing(item)
      setEditFields({
        amount: item.amount ?? '',
        merchant: item.merchant,
        date: item.date,
        note: item.note,
        category: item.category,
        direction: resolved === 'UNKNOWN' ? '' : resolved,
      })
    },
    [directionOverrides],
  )

  const saveEdit = useCallback(async () => {
    if (!editing || !editFields) return
    if (isDirectionAmbiguous(editing) && !editFields.direction) {
      showToast({
        title: 'Select Income or Expense',
        description: 'Choose whether this transaction is an Expense or Income before saving.',
        variant: 'error',
      })
      return
    }
    setLoading(true)
    try {
      const explicitDir = editFields.direction || undefined
      if (isNative) {
        await SmsPlugin.updateTransaction({
          id: editing.id,
          amount: editFields.amount || null,
          merchant: editFields.merchant || null,
          date: editFields.date || null,
          note: editFields.note || null,
          type: editFields.category || null,
          direction: explicitDir ?? null,
        })
        await SmsPlugin.confirmTransaction({ id: editing.id, direction: explicitDir })
        await load()
      } else if (!editing.id.startsWith('sim-')) {
        const paise = parseRupeesToPaise(editFields.amount)
        if (!paise || paise <= 0) {
          throw new Error('Enter a valid positive amount before confirming.')
        }
        const fallbackDir = resolveEffectiveDirection(editing, editFields.direction || null)
        await api.ingestSms(
          {
            amount_paise: paise,
            direction: fallbackDir,
            reference: editing.reference,
            transaction_date: editFields.date || editing.date,
            merchant_or_payer: editFields.merchant || editing.merchant,
            suggested_category: editFields.category || editing.category,
            account_suffix: editing.accountSuffix,
            bank_name: editing.bankName,
            available_balance_paise: editing.availableBalancePaise,
            note: editFields.note || editing.note,
          },
          editing.id,
        )
      }
      const savedId = editing.id
      setItems((current) => current.filter((item) => item.id !== savedId))
      setDirectionOverrides((prev) => {
        if (!(savedId in prev)) return prev
        const next = { ...prev }
        delete next[savedId]
        return next
      })
      setEditing(null)
      setEditFields(null)
      showToast({ title: 'Updated & confirmed', description: 'Transaction saved to your records.' })
      window.dispatchEvent(new CustomEvent('moneytrack:sms-changed'))
    } catch (error) {
      showToast({
        title: 'Could not update',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setLoading(false)
    }
  }, [editing, editFields, isNative, load, showToast])

  const statusBadge = (status: string) => {
    switch (status) {
      case 'PENDING_REVIEW':
        return <Badge tone="warning">Pending review</Badge>
      case 'READY_TO_SYNC':
        return <Badge tone="primary">Pending sync</Badge>
      case 'SYNCED':
        return <Badge tone="positive">Synced</Badge>
      case 'FAILED':
        return <Badge tone="danger">Failed</Badge>
      default:
        return <Badge tone="neutral">{status}</Badge>
    }
  }

  const handleRequestPermissions = useCallback(async () => {
    setLoading(true)
    try {
      const status = await SmsPlugin.requestPermissions()
      await load()
      showToast({
        title: status.granted ? 'Permissions granted' : 'Permissions not granted',
        description: 'SMS receive and notification permissions are needed for auto-detection.',
        variant: status.granted ? 'success' : 'info',
      })
    } catch (error) {
      showToast({
        title: 'Permission request failed',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setLoading(false)
    }
  }, [load, showToast])

  const pendingCount = items.filter(
    (i) => i.status === 'PENDING_REVIEW' || i.status === 'READY_TO_SYNC',
  ).length

  const handleImportHistorical = useCallback(async () => {
    setImporting(true)
    try {
      if (isNative) {
        await SmsPlugin.requestPermissions()
        const res = await SmsPlugin.importHistoricalSms({ days: importDays })
        showToast({
          title: 'SMS import complete',
          description: `Scanned ${res.totalScanned} messages. Found ${res.eligibleFound} transactions (${res.newImported} imported, ${res.duplicatesSkipped} duplicates skipped).`,
          variant: 'success',
        })
        await SmsPlugin.syncNow()
      } else {
        const sampleCount = importDays === 7 ? 2 : importDays === 30 ? 3 : 5
        const simulated: PendingTransaction[] = [
          {
            id: `sim-hist-${Date.now()}-1`,
            status: 'PENDING_REVIEW',
            reason: 'Historical bank SMS debit · Review required',
            createdAtMs: Date.now() - 86400000 * 2,
            amount: '1240.00',
            merchant: 'Swiggy Instamart Bangalore',
            reference: 'UPI/409218491823',
            date: new Date(Date.now() - 86400000 * 2).toISOString().slice(0, 10),
            category: 'Groceries',
            note: 'Historical SMS import',
            sender: 'VM-HDFCBK',
            error: '',
            retryCount: 0,
            notified: false,
          },
          {
            id: `sim-hist-${Date.now()}-2`,
            status: 'PENDING_REVIEW',
            reason: 'Historical bank SMS debit · Review required',
            createdAtMs: Date.now() - 86400000 * 5,
            amount: '699.00',
            merchant: 'Jio Prepaid Recharge',
            reference: 'UPI/408912389182',
            date: new Date(Date.now() - 86400000 * 5).toISOString().slice(0, 10),
            category: 'Bills',
            note: 'Historical SMS import',
            sender: 'AX-ICICIB',
            error: '',
            retryCount: 0,
            notified: false,
          },
          {
            id: `sim-hist-${Date.now()}-3`,
            status: 'PENDING_REVIEW',
            reason: 'Historical bank SMS debit · Review required',
            createdAtMs: Date.now() - 86400000 * 8,
            amount: '2450.00',
            merchant: 'Apollo Pharmacy',
            reference: 'POS/982173198',
            date: new Date(Date.now() - 86400000 * 8).toISOString().slice(0, 10),
            category: 'Healthcare',
            note: 'Historical SMS import',
            sender: 'VK-SBIINB',
            error: '',
            retryCount: 0,
            notified: false,
          },
        ].slice(0, sampleCount)

        setItems((prev) => [...simulated, ...prev])
        showToast({
          title: 'SMS import simulation',
          description: `Imported ${simulated.length} sample historical transactions for review.`,
          variant: 'info',
        })
      }
      setImportModalOpen(false)
      await load()
      window.dispatchEvent(new CustomEvent('moneytrack:sms-changed'))
    } catch (error) {
      showToast({
        title: 'SMS import failed',
        description: error instanceof Error ? error.message : 'Please check SMS permissions.',
        variant: 'error',
      })
    } finally {
      setImporting(false)
    }
  }, [isNative, importDays, load, showToast])

  const handleBulkAuthorise = useCallback(async () => {
    if (items.length === 0) return
    const pendingItems = items.filter(
      (i) => i.status === 'PENDING_REVIEW' || i.status === 'READY_TO_SYNC',
    )
    const confirmable = pendingItems.filter(
      (i) => resolveEffectiveDirection(i, directionOverrides[i.id]) !== 'UNKNOWN',
    )
    const skippedAmbiguousCount = pendingItems.length - confirmable.length

    if (confirmable.length === 0) {
      showToast({
        title: 'Direction required',
        description: 'Choose Expense or Income on each ambiguous SMS before bulk confirming.',
        variant: 'info',
      })
      return
    }

    setLoading(true)
    try {
      const confirmedIds = new Set<string>()
      if (isNative) {
        for (const item of confirmable) {
          const override = directionOverrides[item.id]
          await SmsPlugin.confirmTransaction({ id: item.id, direction: override })
          confirmedIds.add(item.id)
        }
        await SmsPlugin.syncNow()
        await load()
      } else {
        for (const item of confirmable) {
          if (item.id.startsWith('sim-')) {
            confirmedIds.add(item.id)
            continue
          }
          if (item.amount) {
            const paise = parseRupeesToPaise(item.amount)
            if (!paise || paise <= 0) continue
            const dir = resolveEffectiveDirection(item, directionOverrides[item.id])
            if (dir === 'UNKNOWN') continue

            await api.ingestSms(
              {
                amount_paise: paise,
                direction: dir,
                reference: item.reference,
                transaction_date: item.date,
                merchant_or_payer: item.merchant,
                suggested_category: item.category,
                account_suffix: item.accountSuffix,
                bank_name: item.bankName,
                available_balance_paise: item.availableBalancePaise,
                note: item.note,
              },
              item.id,
            )
            confirmedIds.add(item.id)
          }
        }
        setItems((current) => current.filter((item) => !confirmedIds.has(item.id)))
      }
      setDirectionOverrides((prev) => {
        const next = { ...prev }
        for (const id of confirmedIds) delete next[id]
        return next
      })
      showToast({
        title: skippedAmbiguousCount > 0 ? 'Clear items confirmed' : 'All transactions confirmed',
        description:
          skippedAmbiguousCount > 0
            ? `Confirmed ${confirmedIds.size} transactions; skipped ${skippedAmbiguousCount} ambiguous SMS awaiting Income/Expense choice.`
            : `Confirmed and recorded ${confirmedIds.size} transactions.`,
      })
      window.dispatchEvent(new CustomEvent('moneytrack:sms-changed'))
    } catch (error) {
      showToast({
        title: 'Bulk confirmation error',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setLoading(false)
    }
  }, [directionOverrides, isNative, items, load, showToast])

  return (
    <div className="page space-y-5">
      <PageHeader
        eyebrow="SMS review"
        title="SMS Review"
        description="Review transactions detected from bank messages and add them to your records."
        actions={
          <div className="flex flex-wrap gap-2">
            {pendingCount > 1 && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => void handleBulkAuthorise()}
                disabled={loading}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden />
                <span>Confirm all ({pendingCount})</span>
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setImportModalOpen(true)}
              disabled={loading || importing}
            >
              <History className="h-4 w-4" aria-hidden />
              <span>Import SMS history</span>
            </Button>
            {isNative ? (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleRequestPermissions}
                  disabled={loading}
                >
                  <Phone className="h-4 w-4" aria-hidden />
                  Request permission
                </Button>
                <Button onClick={handleSync} disabled={loading} size="sm">
                  <RefreshCw
                    className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'}
                    aria-hidden
                  />
                  Sync now
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      {!isNative && (
        <section className="card unsupported">
          <span className="unsupported-icon">
            <MessageSquare size={30} aria-hidden />
          </span>
          <Badge tone="warning">Android Feature</Badge>
          <h2>SMS detection runs natively on your Android device</h2>
          <p>
            When a bank SMS arrives on Android, MoneyTrack inspects it in the background. If a new
            transaction needs your review, an alert reminds you to confirm its details so it can be
            recorded into your accounts.
          </p>
          <div className="feature-list">
            <span>
              <Check size={17} aria-hidden /> Private, on-device processing
            </span>
            <span>
              <Check size={17} aria-hidden /> You review every transaction
            </span>
            <span>
              <Check size={17} aria-hidden /> Works with any Indian bank SMS
            </span>
          </div>
        </section>
      )}

      {isNative ? (
        <Card className="p-4 sm:p-5">
          <CardHeader
            title="SMS automation"
            description="Automatically detect and save transactions from incoming SMS messages."
            action={
              <Button
                size="sm"
                variant={settings?.smsAutomationEnabled ? 'primary' : 'secondary'}
                loading={settingsLoading}
                onClick={handleToggleAutomation}
              >
                {settings?.smsAutomationEnabled ? 'Enabled' : 'Enable'}
              </Button>
            }
          />
        </Card>
      ) : null}

      {loading && items.length === 0 ? (
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={Inbox}
            title="No SMS transactions to review"
            description="Detected SMS transactions appear here. Enable SMS automation and make sure you've granted SMS permission on your device."
            action={
              isNative ? (
                <Button variant="secondary" size="sm" onClick={handleRequestPermissions}>
                  <Phone className="h-4 w-4" aria-hidden />
                  Request SMS permission
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const ambiguous = isDirectionAmbiguous(item)
            const effectiveDirection = resolveEffectiveDirection(item, directionOverrides[item.id])
            const needsDirection = effectiveDirection === 'UNKNOWN'
            const isCredit = effectiveDirection === 'CREDIT'
            return (
              <Card key={item.id} className="p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    {item.status === 'PENDING_REVIEW' && (
                      <div className="mb-2.5 inline-flex items-center gap-1.5 rounded-lg border border-warning-border bg-warning-soft px-2.5 py-1 text-xs font-medium text-warning">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span>
                          {needsDirection
                            ? 'Direction unclear · Choose Expense or Income before confirming'
                            : isCredit
                              ? 'New transaction · Review and confirm to add to income'
                              : 'New transaction · Review and confirm to add to expenses'}
                        </span>
                      </div>
                    )}
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <p className="text-sm font-semibold text-[var(--text)] truncate">
                        {item.merchant || 'Unknown merchant'}
                      </p>
                      <span
                        className={`shrink-0 tabular-nums text-base font-medium ${
                          isCredit
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[var(--text)]'
                        }`}
                      >
                        {item.amount ? `${isCredit ? '+' : ''}₹${item.amount}` : '—'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)] mb-2">
                      <span>{item.date ? formatDate(item.date) : '—'}</span>
                      <span>·</span>
                      <span>{item.bankName || item.sender || '—'}</span>
                      {item.accountSuffix && (
                        <>
                          <span>·</span>
                          <span>A/c ••{item.accountSuffix}</span>
                        </>
                      )}
                      {item.availableBalance && (
                        <>
                          <span>·</span>
                          <span className="font-medium text-positive">Bal: ₹{item.availableBalance}</span>
                        </>
                      )}
                      {item.reference && (
                        <>
                          <span>·</span>
                          <span className="truncate max-w-xs">{item.reference}</span>
                        </>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {needsDirection ? (
                        <Badge tone="warning">Needs direction</Badge>
                      ) : (
                        <Badge tone={isCredit ? 'positive' : 'neutral'}>
                          {isCredit ? 'Income' : 'Expense'}
                        </Badge>
                      )}
                      {item.classification && (
                        <Badge tone="neutral" className="text-xs">
                          {item.classification.replace(/_/g, ' ')}
                        </Badge>
                      )}
                      <Badge tone="neutral">
                        {item.category || 'Uncategorized'}
                      </Badge>
                      {statusBadge(item.status)}
                      {item.error && <AlertCircle className="h-4 w-4 text-danger" aria-hidden />}
                    </div>
                    {ambiguous && item.status !== 'SYNCED' && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <span className="text-xs text-[var(--muted)]">Classify as:</span>
                        <button
                          type="button"
                          aria-pressed={effectiveDirection === 'DEBIT'}
                          onClick={() =>
                            setDirectionOverrides((prev) => ({ ...prev, [item.id]: 'DEBIT' }))
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                            effectiveDirection === 'DEBIT'
                              ? 'border-primary bg-primary-soft text-primary'
                              : 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)] hover:bg-[var(--surface-muted)]'
                          }`}
                        >
                          Expense (Debit)
                        </button>
                        <button
                          type="button"
                          aria-pressed={effectiveDirection === 'CREDIT'}
                          onClick={() =>
                            setDirectionOverrides((prev) => ({ ...prev, [item.id]: 'CREDIT' }))
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                            effectiveDirection === 'CREDIT'
                              ? 'border-positive-border bg-positive-soft text-positive'
                              : 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text)] hover:bg-[var(--surface-muted)]'
                          }`}
                        >
                          Income (Credit)
                        </button>
                      </div>
                    )}
                    {item.error && (
                      <p className="mt-1 text-[11px] text-danger">{item.error}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 sm:items-end">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => startEdit(item)}
                      disabled={loading || item.status === 'SYNCED'}
                    >
                      <Edit3 className="h-4 w-4" aria-hidden />
                      Edit
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleConfirm(item.id)}
                      disabled={loading || item.status === 'SYNCED' || needsDirection}
                      title={
                        needsDirection
                          ? 'Choose Expense or Income before confirming'
                          : undefined
                      }
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden />
                      {isCredit ? 'Confirm income' : 'Confirm transaction'}
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => handleRejectConfirm(item.id)}
                      disabled={loading}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                      Dismiss
                    </Button>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {editing && editFields && (
        <Modal
          open={Boolean(editing)}
          onClose={() => {
            setEditing(null)
            setEditFields(null)
          }}
          title="Edit transaction"
          size="sm"
        >
          <div className="space-y-4">
            <Field label="Direction">
              <Select
                value={editFields.direction}
                onChange={(e) =>
                  setEditFields({
                    ...editFields,
                    direction: (e.target.value as SmsDirectionChoice | '') || '',
                  })
                }
              >
                <option value="">Select Income or Expense…</option>
                <option value="DEBIT">Expense (Debit)</option>
                <option value="CREDIT">Income (Credit)</option>
              </Select>
            </Field>
            <Field label="Amount (₹)">
              <Input
                value={editFields.amount}
                onChange={(e) =>
                  setEditFields({ ...editFields, amount: e.target.value })
                }
                type="text"
              />
            </Field>
            <Field label="Merchant">
              <Input
                value={editFields.merchant}
                onChange={(e) =>
                  setEditFields({ ...editFields, merchant: e.target.value })
                }
              />
            </Field>
            <Field label="Date">
              <Input
                value={editFields.date}
                onChange={(e) =>
                  setEditFields({ ...editFields, date: e.target.value })
                }
                type="text"
              />
            </Field>
            <div>
              <TypeSelectSheet
                label="Category / Expense Type"
                value={
                  expenseTypes.find(
                    (t) => t.name.toLowerCase() === editFields.category.toLowerCase(),
                  )?.id ?? editFields.category
                }
                onChange={(_val, item) => {
                  setEditFields({ ...editFields, category: item?.name || String(_val) })
                }}
                options={expenseTypes}
                placeholder="Select category..."
                suggestions={expenseTypes.slice(0, 4)}
              />
            </div>
            <Field label="Note">
              <Input
                value={editFields.note}
                onChange={(e) =>
                  setEditFields({ ...editFields, note: e.target.value })
                }
              />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-4 border-t border-[var(--border)] mt-4">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setEditing(null)
                setEditFields(null)
              }}
            >
              Cancel
            </Button>
            <Button size="sm" loading={loading} onClick={saveEdit} disabled={loading}>
              Save & confirm
            </Button>
          </div>
        </Modal>
      )}

      {importModalOpen && (
        <Modal
          open={importModalOpen}
          onClose={() => !importing && setImportModalOpen(false)}
          title="Import historical SMS transactions"
          size="sm"
        >
          <div className="space-y-4">
            <p className="text-sm text-[var(--muted)]">
              MoneyTrack securely scans your device SMS inbox for past bank debits, recharges, and UPI transactions.
            </p>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3 text-xs text-[var(--muted)] space-y-1.5">
              <p className="font-medium text-text">Privacy guarantee</p>
              <p>• SMS processing runs 100% locally on your device.</p>
              <p>• Personal chats and OTPs are ignored and never saved.</p>
              <p>• Transactions are queued for review and only recorded when you confirm them.</p>
            </div>
            <Field label="Import time period">
              <Select
                value={String(importDays)}
                onChange={(e) => setImportDays(Number(e.target.value))}
                disabled={importing}
              >
                <option value="7">Past 7 days</option>
                <option value="15">Past 15 days</option>
                <option value="30">Past 30 days (Recommended)</option>
                <option value="60">Past 60 days</option>
                <option value="90">Past 90 days</option>
                <option value="180">Past 180 days (6 months)</option>
                <option value="0">All available messages</option>
              </Select>
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-4 border-t border-[var(--border)] mt-4">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setImportModalOpen(false)}
              disabled={importing}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={importing}
              onClick={() => void handleImportHistorical()}
              disabled={importing}
            >
              Start import
            </Button>
          </div>
        </Modal>
      )}

      {rejectConfirm && (
        <ConfirmDialog
          open={Boolean(rejectConfirm)}
          onClose={() => setRejectConfirm(null)}
          onConfirm={handleReject}
          loading={loading}
          tone="danger"
          title="Dismiss this transaction?"
          confirmLabel="Dismiss"
          description="This SMS transaction will be removed from review and not saved to your records."
        />
      )}
    </div>
  )
}
