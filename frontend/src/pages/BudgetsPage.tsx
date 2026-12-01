import { ChevronDown, ChevronLeft, ChevronRight, Pencil, Plus, Target, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'

import { AppPage } from '@/components/AppPage'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Field, Input, Select } from '@/components/ui/FormControls'
import { Modal } from '@/components/ui/Modal'
import {
  ExpandableContent,
  ScaleProgressBar,
  StaggerGroup,
  StaggerItem,
} from '@/components/ui/motion'
import { Panel, PanelHeader } from '@/components/ui/Panel'
import { EmptyState, ErrorState, PageSkeleton } from '@/components/ui/States'
import { useApiQuery } from '@/hooks/useApiQuery'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useDataRefresh } from '@/providers/RefreshProvider'
import { useToast } from '@/providers/ToastProvider'
import { api } from '@/services/api'
import { cn } from '@/utils/cn'
import { formatINR, parseRupeesToPaise } from '@/utils/currency'
import { todayIST } from '@/utils/dates'

const DEFAULT_CATEGORIES = [
  'Food',
  'Travel',
  'Utilities',
  'Housing',
  'Shopping',
  'Health',
  'Entertainment',
  'Education',
  'Other',
]

function firstOfMonth(dateStr: string): string {
  return `${dateStr.slice(0, 7)}-01`
}

function shiftMonth(monthIso: string, delta: number): string {
  const [y, m] = monthIso.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + delta, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`
}

function formatMonthLabel(monthIso: string): string {
  const [y, m] = monthIso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

function progressTone(percent: number): string {
  if (percent >= 100) return 'bg-danger'
  if (percent >= 80) return 'bg-warning'
  return 'bg-primary'
}

export function BudgetsPage() {
  useDocumentTitle('Budgets')
  const { invalidate } = useDataRefresh()
  const { showToast } = useToast()

  const [month, setMonth] = useState<string>(() => firstOfMonth(todayIST()))

  // Overall monthly budget modal
  const [monthlyOpen, setMonthlyOpen] = useState(false)
  const [monthlyAmount, setMonthlyAmount] = useState('')
  const [savingMonthly, setSavingMonthly] = useState(false)
  const [deleteMonthlyConfirm, setDeleteMonthlyConfirm] = useState(false)

  // Category budget modal
  const [catOpen, setCatOpen] = useState(false)
  const [catName, setCatName] = useState('Food')
  const [catAmount, setCatAmount] = useState('')
  const [savingCat, setSavingCat] = useState(false)
  const [deleteCatTarget, setDeleteCatTarget] = useState<string | null>(null)
  const [expandedCat, setExpandedCat] = useState<string | null>(null)

  const summaryQuery = useApiQuery(['budgets', 'summary', month], () => api.getBudgetSummary(month))
  const expenseTypesQuery = useApiQuery(['expense-types', 'active-for-budgets'], () =>
    api.listExpenseTypes({ archived: 'exclude', page_size: 200 }),
  )

  const categoryChoices = useMemo(() => {
    const set = new Set<string>(DEFAULT_CATEGORIES)
    for (const item of expenseTypesQuery.data?.items ?? []) {
      if (item.category?.trim()) set.add(item.category.trim())
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [expenseTypesQuery.data])

  const summary = summaryQuery.data
  const budget = summary?.budget ?? null
  const categoryEntries = Object.entries(summary?.category_breakdown ?? {}).sort((a, b) =>
    a[0].localeCompare(b[0]),
  )

  const openMonthlyDialog = () => {
    setMonthlyAmount(budget ? (budget.amount_paise / 100).toString() : '')
    setMonthlyOpen(true)
  }

  const openCategoryDialog = (existingCategory?: string, existingPaise?: number) => {
    setCatName(existingCategory || categoryChoices[0] || 'Food')
    setCatAmount(existingPaise ? (existingPaise / 100).toString() : '')
    setCatOpen(true)
  }

  const handleSaveMonthly = async (e: React.FormEvent) => {
    e.preventDefault()
    const paise = parseRupeesToPaise(monthlyAmount)
    if (!paise || paise <= 0) {
      showToast({
        title: 'Invalid budget amount',
        description: 'Enter a positive monthly limit.',
        variant: 'error',
      })
      return
    }
    setSavingMonthly(true)
    try {
      await api.upsertMonthlyBudget({ budget_period: month, amount_paise: paise })
      setMonthlyOpen(false)
      invalidate()
      summaryQuery.refetch()
      showToast({ title: 'Monthly budget saved', description: `${formatMonthLabel(month)} updated.` })
    } catch (err) {
      showToast({
        title: 'Could not save budget',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setSavingMonthly(false)
    }
  }

  const handleDeleteMonthly = async () => {
    try {
      await api.deleteMonthlyBudget(month)
      setDeleteMonthlyConfirm(false)
      invalidate()
      summaryQuery.refetch()
      showToast({ title: 'Monthly budget removed' })
    } catch (err) {
      showToast({
        title: 'Could not delete budget',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    }
  }

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    const paise = parseRupeesToPaise(catAmount)
    if (!paise || paise <= 0 || !catName.trim()) {
      showToast({
        title: 'Invalid category budget',
        description: 'Select a category and enter a positive limit.',
        variant: 'error',
      })
      return
    }
    setSavingCat(true)
    try {
      await api.upsertCategoryBudget({
        category: catName.trim(),
        budget_period: month,
        amount_paise: paise,
      })
      setCatOpen(false)
      invalidate()
      summaryQuery.refetch()
      showToast({ title: 'Category limit saved', description: `${catName.trim()} updated.` })
    } catch (err) {
      showToast({
        title: 'Could not save category budget',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    } finally {
      setSavingCat(false)
    }
  }

  const handleDeleteCategory = async () => {
    if (!deleteCatTarget) return
    try {
      await api.deleteCategoryBudget(deleteCatTarget, month)
      setDeleteCatTarget(null)
      invalidate()
      summaryQuery.refetch()
      showToast({ title: 'Category limit removed' })
    } catch (err) {
      showToast({
        title: 'Could not delete category limit',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      })
    }
  }

  if (summaryQuery.loading && !summary) {
    return (
      <AppPage>
        <PageSkeleton />
      </AppPage>
    )
  }

  if (summaryQuery.error && !summary) {
    return (
      <AppPage>
        <ErrorState
          title="Could not load budgets"
          description={summaryQuery.error.message}
          onRetry={summaryQuery.refetch}
        />
      </AppPage>
    )
  }

  const overallPercent = Math.min(100, Math.max(0, summary?.percentage_used ?? 0))

  return (
    <AppPage>
      <PageHeader
        eyebrow="Spending plans"
        title="Budgets"
        description="Set monthly spending limits and track how much room remains."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-border bg-surface p-0.5">
              <button
                type="button"
                onClick={() => setMonth((m) => shiftMonth(m, -1))}
                className="flex h-10 w-10 items-center justify-center rounded-md text-muted hover:bg-surface-raised hover:text-text sm:h-8 sm:w-8"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="min-w-[112px] px-2 text-center text-xs font-medium text-text sm:min-w-[126px]">
                {formatMonthLabel(month)}
              </span>
              <button
                type="button"
                onClick={() => setMonth((m) => shiftMonth(m, 1))}
                className="flex h-10 w-10 items-center justify-center rounded-md text-muted hover:bg-surface-raised hover:text-text sm:h-8 sm:w-8"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <Button variant="primary" size="sm" onClick={() => openCategoryDialog()}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Category limit
            </Button>
          </div>
        }
      />

      <Panel className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary-soft text-primary">
                <Target className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-sm font-semibold text-text">Monthly overall budget</h2>
              {budget ? (
                <Badge
                  tone={
                    (summary?.percentage_used ?? 0) >= 100
                      ? 'danger'
                      : (summary?.percentage_used ?? 0) >= 80
                        ? 'warning'
                        : 'positive'
                  }
                >
                  {summary?.percentage_used?.toFixed(0) ?? 0}% used
                </Badge>
              ) : null}
            </div>
            <p className="mt-2 font-mono text-2xl font-medium tabular-nums text-text sm:text-3xl">
              {budget ? formatINR(budget.amount_paise) : 'Not configured'}
            </p>
            <p className="mt-1 text-xs text-muted">
              Spent {formatINR(summary?.spent ?? 0)} across {summary?.transaction_count ?? 0}{' '}
              expense{(summary?.transaction_count ?? 0) === 1 ? '' : 's'} this month
              {summary?.remaining != null
                ? ` · ${summary.remaining >= 0 ? `${formatINR(summary.remaining)} remaining` : `${formatINR(Math.abs(summary.remaining))} over limit`}`
                : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={openMonthlyDialog}>
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              {budget ? 'Edit budget' : 'Set monthly budget'}
            </Button>
            {budget ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setDeleteMonthlyConfirm(true)}
                aria-label="Delete monthly budget"
              >
                <Trash2 className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        </div>

        {budget ? (
          <div className="mt-5">
            <ScaleProgressBar
              percent={overallPercent}
              trackClassName="h-2.5"
              barClassName={progressTone(summary?.percentage_used ?? 0)}
            />
          </div>
        ) : null}
      </Panel>

      <Panel className="mt-4">
        <PanelHeader
          title="Category limits"
          description="Track monthly spending targets per category"
          action={
            <Button variant="ghost" size="sm" onClick={() => openCategoryDialog()}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add category limit
            </Button>
          }
        />

        {categoryEntries.length === 0 ? (
          <EmptyState
            icon={Target}
            title="No category limits yet"
            description="Add limits for Food, Travel, Utilities or any other category to keep spending predictable."
            action={
              <Button variant="primary" size="sm" onClick={() => openCategoryDialog()}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add category limit
              </Button>
            }
          />
        ) : (
          <StaggerGroup
            key={month}
            staggerSeconds={0.03}
            className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-3"
          >
            {categoryEntries.map(([category, info]) => {
              const barPct = Math.min(100, Math.max(0, info.percentage_used))
              const isOver = info.percentage_used >= 100
              const isWarning = !isOver && info.percentage_used >= 80
              const isExpanded = expandedCat === category
              const avgPerTxn =
                info.transaction_count > 0
                  ? Math.round(info.spent_paise / info.transaction_count)
                  : 0

              return (
                <StaggerItem key={category}>
                  <div
                    className={cn(
                      'rounded-xl border bg-surface-raised p-4 transition-colors',
                      isOver
                        ? 'border-danger/40'
                        : isWarning
                          ? 'border-warning/40'
                          : 'border-border',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedCat(isExpanded ? null : category)}
                        aria-expanded={isExpanded}
                        className="group min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-sm font-semibold text-text">{category}</p>
                          {isOver ? (
                            <Badge tone="danger">Over</Badge>
                          ) : isWarning ? (
                            <Badge tone="warning">Warning</Badge>
                          ) : null}
                          <ChevronDown
                            className={cn(
                              'h-3.5 w-3.5 shrink-0 text-muted transition-transform duration-200',
                              isExpanded && 'rotate-180',
                            )}
                            aria-hidden="true"
                          />
                        </div>
                        <p className="mt-0.5 font-mono text-xs tabular-nums text-muted">
                          {formatINR(info.spent_paise)} / {formatINR(info.budget_paise)}
                        </p>
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openCategoryDialog(category, info.budget_paise)}
                          className="flex h-9 w-9 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface hover:text-text active:scale-95 sm:h-7 sm:w-7"
                          aria-label={`Edit ${category} budget`}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteCatTarget(category)}
                          className="flex h-9 w-9 items-center justify-center rounded-md text-muted transition-colors hover:bg-danger-soft hover:text-danger active:scale-95 sm:h-7 sm:w-7"
                          aria-label={`Delete ${category} budget`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <ScaleProgressBar
                      percent={barPct}
                      trackClassName="mt-3 h-2 bg-surface"
                      barClassName={progressTone(info.percentage_used)}
                    />

                    <div className="mt-2 flex items-center justify-between text-[11px] text-muted">
                      <span>
                        {info.remaining_paise >= 0
                          ? `${formatINR(info.remaining_paise)} left`
                          : `${formatINR(Math.abs(info.remaining_paise))} over`}
                      </span>
                      <span className="font-mono tabular-nums">
                        {info.percentage_used.toFixed(0)}% · {info.transaction_count} txn
                      </span>
                    </div>

                    <ExpandableContent open={isExpanded}>
                      <div className="mt-3 space-y-1.5 border-t border-border pt-2.5 text-[11px] text-muted">
                        <div className="flex items-center justify-between">
                          <span>Avg per transaction</span>
                          <span className="font-mono tabular-nums text-text">
                            {formatINR(avgPerTxn)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Status</span>
                          <span
                            className={cn(
                              'font-medium',
                              isOver ? 'text-danger' : isWarning ? 'text-warning' : 'text-positive',
                            )}
                          >
                            {isOver
                              ? 'Exceeded monthly cap'
                              : isWarning
                                ? 'Approaching 80% threshold'
                                : 'On track'}
                          </span>
                        </div>
                      </div>
                    </ExpandableContent>
                  </div>
                </StaggerItem>
              )
            })}
          </StaggerGroup>
        )}
      </Panel>

      <Modal
        open={monthlyOpen}
        onClose={() => setMonthlyOpen(false)}
        title="Monthly overall budget"
        description={`Set your spending limit for ${formatMonthLabel(month)}.`}
        size="sm"
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="ghost" onClick={() => setMonthlyOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="monthly-budget-form" loading={savingMonthly}>
              Save budget
            </Button>
          </div>
        }
      >
        <form id="monthly-budget-form" onSubmit={handleSaveMonthly} className="space-y-4">
          <Field label="Monthly limit (₹)" required>
            <Input
              type="text"
              inputMode="decimal"
              required
              value={monthlyAmount}
              onChange={(e) => setMonthlyAmount(e.target.value)}
              placeholder="e.g. 25000"
              autoFocus
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={catOpen}
        onClose={() => setCatOpen(false)}
        title="Category spending limit"
        description={`Choose a category budget for ${formatMonthLabel(month)}.`}
        size="sm"
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button variant="ghost" onClick={() => setCatOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="cat-budget-form" loading={savingCat}>
              Save limit
            </Button>
          </div>
        }
      >
        <form id="cat-budget-form" onSubmit={handleSaveCategory} className="space-y-4">
          <Field label="Category" required>
            <Select value={catName} onChange={(e) => setCatName(e.target.value)}>
              {categoryChoices.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Monthly limit (₹)" required>
            <Input
              type="text"
              inputMode="decimal"
              required
              value={catAmount}
              onChange={(e) => setCatAmount(e.target.value)}
              placeholder="e.g. 6000"
            />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteMonthlyConfirm}
        onClose={() => setDeleteMonthlyConfirm(false)}
        onConfirm={() => void handleDeleteMonthly()}
        tone="danger"
        title="Remove monthly budget?"
        confirmLabel="Remove"
        description={`Clear the overall spending limit for ${formatMonthLabel(month)}? Your transactions remain intact.`}
      />

      <ConfirmDialog
        open={Boolean(deleteCatTarget)}
        onClose={() => setDeleteCatTarget(null)}
        onConfirm={() => void handleDeleteCategory()}
        tone="danger"
        title={`Remove ${deleteCatTarget ?? ''} budget?`}
        confirmLabel="Remove"
        description="This removes only the monthly target for this category. Past expenses stay untouched."
      />
    </AppPage>
  )
}
