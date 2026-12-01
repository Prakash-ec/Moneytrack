/**
 * Coordinates confirmed backend balance updates with wallet transaction animations.
 *
 * Strictly read-only with respect to financial state: this module never calculates,
 * caches, or fabricates financial balances. It only remembers the last authoritative
 * `consolidated_balance_paise` seen for a specific authenticated `userId` so that
 * confirmed backend changes can trigger a matching visual note-entry or note-exit pulse.
 */

export type ConfirmedMutationKind = 'income' | 'expense' | 'edit' | 'delete' | 'transfer' | 'account'

interface BalanceBaseline {
  userId: number | string | null
  balancePaise: number
}

let lastBaseline: BalanceBaseline | null = null
let lastConfirmedMutationAt = 0

/**
 * Records that a backend-confirmed financial mutation succeeded (HTTP 2xx).
 * Must never be called for failed requests, offline queue fallbacks, or duplicates.
 */
export function notifyConfirmedLedgerMutation(kind: ConfirmedMutationKind): void {
  lastConfirmedMutationAt = Date.now()
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('moneytrack:ledger-mutated', { detail: { kind, at: lastConfirmedMutationAt } }),
    )
  }
}

/**
 * Clears the stored baseline (for example on logout or account switch) so the next
 * authenticated session never animates a spurious delta from a previous user.
 */
export function resetWalletBalanceBaseline(): void {
  lastBaseline = null
  lastConfirmedMutationAt = 0
}

/**
 * Compares a newly fetched authoritative balance against the last authoritative baseline
 * for the same user. Returns `'in'`, `'out'`, or `null` (when unchanged, initial load,
 * unavailable, or user changed).
 */
export function reconcileWalletBalanceTransition(params: {
  userId: number | string | null
  balancePaise: number | null | undefined
}): { direction: 'in' | 'out' | null; deltaPaise: number } {
  const { userId, balancePaise } = params

  if (balancePaise === null || balancePaise === undefined || !Number.isFinite(balancePaise)) {
    return { direction: null, deltaPaise: 0 }
  }

  const safeBalance = Math.trunc(balancePaise)

  if (!lastBaseline || lastBaseline.userId !== userId) {
    lastBaseline = { userId, balancePaise: safeBalance }
    return { direction: null, deltaPaise: 0 }
  }

  const delta = safeBalance - lastBaseline.balancePaise
  lastBaseline = { userId, balancePaise: safeBalance }

  if (delta === 0) {
    return { direction: null, deltaPaise: 0 }
  }

  return {
    direction: delta > 0 ? 'in' : 'out',
    deltaPaise: delta,
  }
}

export function getLastConfirmedMutationTimestamp(): number {
  return lastConfirmedMutationAt
}
