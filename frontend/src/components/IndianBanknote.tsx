import inr10Url from '@/assets/banknotes/inr-10.jpg'
import inr20Url from '@/assets/banknotes/inr-20.jpg'
import inr50Url from '@/assets/banknotes/inr-50.jpg'
import inr100Url from '@/assets/banknotes/inr-100.jpg'
import inr200Url from '@/assets/banknotes/inr-200.jpg'
import inr500Url from '@/assets/banknotes/inr-500.jpg'
import { cn } from '@/utils/cn'

export type BanknoteDenomination = 10 | 20 | 50 | 100 | 200 | 500

export interface BanknoteAssetMeta {
  denomination: BanknoteDenomination
  label: string
  colorName: string
  imageUrl: string
  aspectRatio: number
}

/**
 * Shared authentic Reserve Bank of India Mahatma Gandhi (New) Series specimen assets
 * (GODL-India licensed, single-sided obverse web thumbnails; withdrawn ₹2,000 excluded).
 * Used consistently across both the 3D wallet stack and the Make It Rain celebration.
 */
export const BANKNOTE_ASSETS: Record<BanknoteDenomination, BanknoteAssetMeta> = {
  10: {
    denomination: 10,
    label: '₹10',
    colorName: 'Chocolate Brown',
    imageUrl: inr10Url,
    aspectRatio: 123 / 63,
  },
  20: {
    denomination: 20,
    label: '₹20',
    colorName: 'Greenish Yellow',
    imageUrl: inr20Url,
    aspectRatio: 129 / 63,
  },
  50: {
    denomination: 50,
    label: '₹50',
    colorName: 'Fluorescent Blue',
    imageUrl: inr50Url,
    aspectRatio: 135 / 66,
  },
  100: {
    denomination: 100,
    label: '₹100',
    colorName: 'Lavender',
    imageUrl: inr100Url,
    aspectRatio: 142 / 66,
  },
  200: {
    denomination: 200,
    label: '₹200',
    colorName: 'Bright Yellow',
    imageUrl: inr200Url,
    aspectRatio: 146 / 66,
  },
  500: {
    denomination: 500,
    label: '₹500',
    colorName: 'Stone Grey',
    imageUrl: inr500Url,
    aspectRatio: 150 / 66,
  },
}

/**
 * Curated ordering for emerging wallet stack so every balance tier displays a varied,
 * recognizable mix of authentic circulating INR denominations.
 */
export const WALLET_NOTE_SEQUENCE: BanknoteDenomination[] = [
  100,
  500,
  50,
  200,
  20,
  10,
  500,
  100,
]

export const RAIN_NOTE_SEQUENCE: BanknoteDenomination[] = [
  500,
  200,
  100,
  50,
  20,
  10,
]

interface IndianBanknoteProps {
  denomination: BanknoteDenomination
  className?: string
  compact?: boolean
  showCrease?: boolean
}

/**
 * Renders an authentic single-sided RBI Mahatma Gandhi New Series specimen banknote
 * with realistic subtle paper lighting, edge rim, and optional center fold crease.
 * Purely decorative — never represents actual spendable cash.
 */
export function IndianBanknote({
  denomination,
  className,
  compact = false,
  showCrease = true,
}: IndianBanknoteProps) {
  const asset = BANKNOTE_ASSETS[denomination]

  return (
    <div
      data-denomination={denomination}
      className={cn(
        'relative h-full w-full select-none overflow-hidden rounded-[6px] border border-white/25 bg-[#f7f4eb] shadow-[0_6px_14px_rgba(0,0,0,0.34)]',
        className,
      )}
    >
      <img
        src={asset.imageUrl}
        alt=""
        draggable={false}
        loading="eager"
        decoding="async"
        className="pointer-events-none block h-full w-full object-cover object-center"
      />

      {/* Subtle realistic paper fold crease & directional studio sheen */}
      {showCrease && !compact ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(255,255,255,0.08) 0%, transparent 24%, rgba(255,255,255,0.16) 49%, rgba(0,0,0,0.09) 51%, transparent 56%, rgba(0,0,0,0.06) 100%)',
          }}
        />
      ) : null}

      {/* Crisp inner parchment rim highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[5px] ring-1 ring-inset ring-black/15"
      />
    </div>
  )
}
