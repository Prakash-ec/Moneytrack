export type SmsDirectionChoice = 'CREDIT' | 'DEBIT'

export interface SmsDirectionInput {
  direction?: string | null
  classification?: string | null
  reason?: string
  note?: string
  category?: string
}

export function isDirectionAmbiguous(
  item: Pick<SmsDirectionInput, 'direction' | 'classification'>,
): boolean {
  const dir = (item.direction ?? '').toUpperCase()
  return dir === 'UNKNOWN' || dir === 'PENDING' || item.classification === 'AMBIGUOUS_REVIEW'
}

export function isCreditItem(item: SmsDirectionInput): boolean {
  if (
    item.direction === 'CREDIT' ||
    item.classification === 'BANK_CREDIT' ||
    item.classification === 'UPI_CREDIT'
  ) {
    return true
  }
  if (item.direction === 'DEBIT' || isDirectionAmbiguous(item)) return false
  const noteLower = (item.note ?? '').toLowerCase()
  if (noteLower.includes('credit card')) return false
  return (
    item.reason?.toLowerCase().includes('credited') === true ||
    noteLower.includes('credited') ||
    item.category?.toLowerCase() === 'salary' ||
    item.category?.toLowerCase() === 'income'
  )
}

export function resolveEffectiveDirection(
  item: SmsDirectionInput,
  override?: SmsDirectionChoice | null,
): SmsDirectionChoice | 'UNKNOWN' {
  if (override === 'CREDIT' || override === 'DEBIT') return override
  if (isDirectionAmbiguous(item)) return 'UNKNOWN'
  return isCreditItem(item) ? 'CREDIT' : 'DEBIT'
}
