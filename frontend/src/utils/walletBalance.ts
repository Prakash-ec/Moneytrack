/**
 * Authoritative balance-to-wallet fullness normalization.
 *
 * Uses integer paise from the backend dashboard (`consolidated_balance_paise` /
 * `total_bank_balance_paise`) as the sole source of truth.
 *
 * Visual fullness is a relative, non-linear logarithmic indicator intended purely
 * for aesthetic feedback. A specific number of visual notes never implies a fixed
 * rupee denomination.
 */

export type WalletBalanceStatus =
  | 'unavailable'
  | 'negative'
  | 'zero'
  | 'low'
  | 'moderate'
  | 'high'
  | 'abundant'

export interface WalletScaleConfig {
  /**
   * Reference rupee amount (~₹1,000) used to keep small balances visibly distinct
   * from zero on a logarithmic scale.
   */
  referenceUnitRupees: number
  /**
   * Soft saturation ceiling in rupees (~₹5,00,000) where the wallet approaches
   * visual fullness without clamping out larger balances abruptly.
   */
  softCapRupees: number
  /** Maximum number of stylized notes rendered in the wallet fan. */
  maxNotes: number
}

export const DEFAULT_WALLET_SCALE_CONFIG: WalletScaleConfig = {
  referenceUnitRupees: 1_000,
  softCapRupees: 500_000,
  maxNotes: 8,
}

export interface WalletVisualState {
  status: WalletBalanceStatus
  /** Normalized visual fullness in [0, 1]. Always 0 for unavailable, negative, and zero. */
  fullness: number
  /** Number of stylized notes visible inside the wallet pocket (0..maxNotes). */
  visibleNoteCount: number
  /** Vertical emergence ratio [0..1] controlling how high the notes rise above the pocket lip. */
  emergeRatio: number
  /** Emerald glow intensity [0..1] inside the wallet chamber. */
  glowIntensity: number
  /** Short accessible status badge text. */
  statusLabel: string
  /** Helpful non-color-only descriptor beneath or announced with the wallet. */
  helperText: string
  /** True when the wallet should display a subtle warning treatment instead of emerald fullness. */
  isWarning: boolean
}

/**
 * Maps an authoritative balance in integer paise (or null when unavailable) into
 * normalized visual wallet properties.
 */
export function normalizeWalletBalance(
  balancePaise: number | null | undefined,
  options?: {
    isUnavailable?: boolean
    scale?: Partial<WalletScaleConfig>
  },
): WalletVisualState {
  const scale: WalletScaleConfig = {
    ...DEFAULT_WALLET_SCALE_CONFIG,
    ...(options?.scale ?? {}),
  }

  if (options?.isUnavailable || balancePaise === null || balancePaise === undefined || !Number.isFinite(balancePaise)) {
    return {
      status: 'unavailable',
      fullness: 0,
      visibleNoteCount: 0,
      emergeRatio: 0,
      glowIntensity: 0.14,
      statusLabel: 'Balance unavailable',
      helperText: 'Waiting for authoritative account balance from server.',
      isWarning: false,
    }
  }

  const safePaise = Math.trunc(balancePaise)

  if (safePaise < 0) {
    return {
      status: 'negative',
      fullness: 0,
      visibleNoteCount: 0,
      emergeRatio: 0,
      glowIntensity: 0.22,
      statusLabel: 'Overdrawn',
      helperText: 'Available balance is negative. Wallet pocket remains empty.',
      isWarning: true,
    }
  }

  if (safePaise === 0) {
    return {
      status: 'zero',
      fullness: 0,
      visibleNoteCount: 0,
      emergeRatio: 0,
      glowIntensity: 0.18,
      statusLabel: 'Empty wallet',
      helperText: 'No available balance yet. Add an account or record income to fill your wallet.',
      isWarning: false,
    }
  }

  const rupees = safePaise / 100
  const ref = Math.max(1, scale.referenceUnitRupees)
  const cap = Math.max(ref * 10, scale.softCapRupees)

  // Smooth log10 curve in [0.10, 1.0] so low balances (e.g. ₹250) still show a subtle
  // minimal slip while larger balances smoothly fill toward 1.0 without cliff jumps.
  const rawLog = Math.log10(1 + rupees / ref) / Math.log10(1 + cap / ref)
  const fullness = Math.max(0.1, Math.min(1, rawLog))

  let status: WalletBalanceStatus = 'low'
  let statusLabel = 'Light reserve'
  let helperText = 'Tap wallet to inspect or drag to tilt in 3D.'

  if (fullness >= 0.82) {
    status = 'abundant'
    statusLabel = 'Well funded'
  } else if (fullness >= 0.56) {
    status = 'high'
    statusLabel = 'Healthy balance'
  } else if (fullness >= 0.3) {
    status = 'moderate'
    statusLabel = 'Steady reserve'
  }

  const visibleNoteCount = Math.max(
    1,
    Math.min(scale.maxNotes, Math.round(1 + fullness * (scale.maxNotes - 1))),
  )
  const emergeRatio = Math.max(0.24, Math.min(1, 0.22 + fullness * 0.78))
  const glowIntensity = Math.max(0.32, Math.min(1, 0.3 + fullness * 0.7))

  return {
    status,
    fullness,
    visibleNoteCount,
    emergeRatio,
    glowIntensity,
    statusLabel,
    helperText,
    isWarning: false,
  }
}
