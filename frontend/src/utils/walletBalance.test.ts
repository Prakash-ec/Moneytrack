import { beforeEach, describe, expect, it } from 'vitest'

import {
  BANKNOTE_ASSETS,
  RAIN_NOTE_SEQUENCE,
  WALLET_NOTE_SEQUENCE,
} from '@/components/IndianBanknote'
import { normalizeWalletBalance } from './walletBalance'
import {
  reconcileWalletBalanceTransition,
  resetWalletBalanceBaseline,
} from './walletEvents'

describe('normalizeWalletBalance', () => {
  it('handles unavailable and non-finite balances without fabricating zero', () => {
    const nullState = normalizeWalletBalance(null)
    expect(nullState.status).toBe('unavailable')
    expect(nullState.fullness).toBe(0)
    expect(nullState.visibleNoteCount).toBe(0)

    const flaggedUnavailable = normalizeWalletBalance(0, { isUnavailable: true })
    expect(flaggedUnavailable.status).toBe('unavailable')
    expect(flaggedUnavailable.visibleNoteCount).toBe(0)
  })

  it('handles negative balance with warning treatment and empty pocket', () => {
    const state = normalizeWalletBalance(-45_000)
    expect(state.status).toBe('negative')
    expect(state.fullness).toBe(0)
    expect(state.visibleNoteCount).toBe(0)
    expect(state.isWarning).toBe(true)
    expect(state.statusLabel).toBe('Overdrawn')
  })

  it('handles zero balance with empty wallet state', () => {
    const state = normalizeWalletBalance(0)
    expect(state.status).toBe('zero')
    expect(state.fullness).toBe(0)
    expect(state.visibleNoteCount).toBe(0)
    expect(state.isWarning).toBe(false)
    expect(state.statusLabel).toBe('Empty wallet')
  })

  it('scales positive balances monotonically from low to abundant', () => {
    const low = normalizeWalletBalance(50_000) // ₹500
    const moderate = normalizeWalletBalance(800_000) // ₹8,000
    const high = normalizeWalletBalance(7_500_000) // ₹75,000
    const abundant = normalizeWalletBalance(60_000_000) // ₹6,00,000

    expect(low.status).toBe('low')
    expect(low.visibleNoteCount).toBeGreaterThanOrEqual(1)

    expect(moderate.fullness).toBeGreaterThan(low.fullness)
    expect(moderate.visibleNoteCount).toBeGreaterThanOrEqual(low.visibleNoteCount)

    expect(high.fullness).toBeGreaterThan(moderate.fullness)
    expect(high.visibleNoteCount).toBeGreaterThanOrEqual(moderate.visibleNoteCount)

    expect(abundant.status).toBe('abundant')
    expect(abundant.fullness).toBe(1)
    expect(abundant.visibleNoteCount).toBe(8)
  })

  it('supports custom configurable visual scale', () => {
    const state = normalizeWalletBalance(1_000_000, {
      scale: { referenceUnitRupees: 500, softCapRupees: 20_000, maxNotes: 6 },
    })
    expect(state.visibleNoteCount).toBeLessThanOrEqual(6)
    expect(state.fullness).toBeGreaterThan(0.5)
  })
})

describe('reconcileWalletBalanceTransition', () => {
  beforeEach(() => {
    resetWalletBalanceBaseline()
  })

  it('does not animate on initial baseline load', () => {
    expect(reconcileWalletBalanceTransition({ userId: 1, balancePaise: 500_000 })).toEqual({
      direction: null,
      deltaPaise: 0,
    })
  })

  it('animates in on balance increase and out on balance decrease', () => {
    reconcileWalletBalanceTransition({ userId: 1, balancePaise: 500_000 })

    expect(reconcileWalletBalanceTransition({ userId: 1, balancePaise: 750_000 })).toEqual({
      direction: 'in',
      deltaPaise: 250_000,
    })

    expect(reconcileWalletBalanceTransition({ userId: 1, balancePaise: 700_000 })).toEqual({
      direction: 'out',
      deltaPaise: -50_000,
    })
  })

  it('does not animate when balance is unchanged (duplicate or no-op edit)', () => {
    reconcileWalletBalanceTransition({ userId: 1, balancePaise: 500_000 })
    expect(reconcileWalletBalanceTransition({ userId: 1, balancePaise: 500_000 })).toEqual({
      direction: null,
      deltaPaise: 0,
    })
  })

  it('resets baseline cleanly when switching users', () => {
    reconcileWalletBalanceTransition({ userId: 1, balancePaise: 500_000 })
    expect(reconcileWalletBalanceTransition({ userId: 2, balancePaise: 100_000 })).toEqual({
      direction: null,
      deltaPaise: 0,
    })
  })
})

describe('authentic Indian banknote collection', () => {
  it('provides active ₹10-₹500 MG New Series specimens without ₹2000', () => {
    const keys = Object.keys(BANKNOTE_ASSETS).map(Number).sort((a, b) => a - b)
    expect(keys).toEqual([10, 20, 50, 100, 200, 500])
    expect(Object.prototype.hasOwnProperty.call(BANKNOTE_ASSETS, 2000)).toBe(false)

    for (const denom of WALLET_NOTE_SEQUENCE) {
      expect(BANKNOTE_ASSETS[denom]).toBeDefined()
    }
    for (const denom of RAIN_NOTE_SEQUENCE) {
      expect(BANKNOTE_ASSETS[denom]).toBeDefined()
    }
  })
})
