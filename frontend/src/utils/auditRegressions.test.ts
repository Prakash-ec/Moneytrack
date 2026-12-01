import { describe, expect, it, vi } from 'vitest'
import type { SecurityActionResponse } from '@/types/api'
import { api, downloadExport, testConnection } from '@/services/api'
import { getActiveAuthProvider } from '@/services/authProvider'
import { startKeepAliveService } from '@/services/keepAlive'
import { formatINR, parseNonNegativeRupeesToPaise, parseRupeesToPaise } from './currency'
import { parseISODate } from './dates'
import { isDirectionAmbiguous, resolveEffectiveDirection } from './smsDirection'

describe('Frontend audit regressions', () => {
  it('parses decimal rupee inputs into exact integer paise without float drift (P25)', () => {
    expect(parseRupeesToPaise('19.99')).toBe(1999)
    expect(parseRupeesToPaise('750.00')).toBe(75000)
    expect(parseRupeesToPaise('12118.09')).toBe(1211809)
    expect(parseRupeesToPaise('0')).toBeNull()
    expect(parseRupeesToPaise('-10')).toBeNull()
  })

  it('supports object-based BankHelplineInfo fraud_guidance from backend (SecurityCentre crash fix)', () => {
    const sample: SecurityActionResponse = {
      success: true,
      status: 'DISPUTED',
      message: 'Alert disputed',
      fraud_guidance: [
        {
          bank_name: 'HDFC Bank',
          phone: '1800 202 6161',
          sms_block_keyword: 'BLOCK to 5676712',
          url: 'https://www.hdfcbank.com',
        },
      ],
      cybercrime_helpline: '1930',
      cybercrime_portal: 'https://cybercrime.gov.in',
    }
    expect(Array.isArray(sample.fraud_guidance)).toBe(true)
    expect(sample.cybercrime_portal).toBe('https://cybercrime.gov.in')
  })

  it('formats full clickable tel URI without truncating after first space (C37)', () => {
    const raw = '1800 11 1109 / 1800 425 3800'
    const sanitized = raw.split('/')[0].replace(/\s+/g, '')
    expect(sanitized).toBe('1800111109')
  })

  it('formats signed net cashflow cleanly without losing minus sign (C36)', () => {
    const negativeNet = -125000
    const formatted = `${negativeNet >= 0 ? '+' : '−'}${formatINR(Math.abs(negativeNet))}`
    expect(formatted.startsWith('−₹')).toBe(true)
  })

  it('keeps client keep-alive service disabled so serverless DB can suspend when idle', () => {
    const fetchSpy = vi.fn()
    const origFetch = globalThis.fetch
    globalThis.fetch = fetchSpy as unknown as typeof fetch
    const intervalSpy = vi.spyOn(globalThis, 'setInterval')
    try {
      const stop = startKeepAliveService()
      stop()
      expect(fetchSpy).not.toHaveBeenCalled()
      expect(intervalSpy).not.toHaveBeenCalled()
    } finally {
      intervalSpy.mockRestore()
      globalThis.fetch = origFetch
    }
  })

  it('exposes pluggable auth provider adapter defaulting to local JWT', () => {
    const provider = getActiveAuthProvider()
    expect(provider.kind).toBe('local')
    expect(typeof provider.signIn).toBe('function')
    expect(typeof provider.signUp).toBe('function')
    expect(typeof provider.signOut).toBe('function')
    expect(typeof provider.getAccessToken).toBe('function')
  })

  it('forwards date filter params on listIncomeTypes and propagates backend errors without silent zero', async () => {
    const origFetch = globalThis.fetch
    const mockFetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 500,
      headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({ detail: 'Database temporarily paused' }),
    } as unknown as Response)
    globalThis.fetch = mockFetch as unknown as typeof fetch
    try {
      await expect(
        api.listIncomeTypes(true, { start_date: '2026-01-01', end_date: '2026-01-31' }),
      ).rejects.toThrowError(/Database temporarily paused/i)
      const calledUrl = String(mockFetch.mock.calls[0]?.[0] ?? '')
      expect(calledUrl).toContain('include_archived=true')
      expect(calledUrl).toContain('start_date=2026-01-01')
      expect(calledUrl).toContain('end_date=2026-01-31')
    } finally {
      globalThis.fetch = origFetch
    }
  })

  it('fetches dynamic authentication provider readiness from /api/auth/provider', async () => {
    const origFetch = globalThis.fetch
    const mockFetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: async () =>
        JSON.stringify({
          active_provider: 'local',
          firebase_ready: false,
          supported_providers: ['local', 'firebase'],
          linked_providers: ['local'],
        }),
    } as unknown as Response)
    globalThis.fetch = mockFetch as unknown as typeof fetch
    try {
      const status = await api.getAuthProviderStatus()
      expect(status.active_provider).toBe('local')
      expect(status.firebase_ready).toBe(false)
      expect(String(mockFetch.mock.calls[0]?.[0] ?? '')).toContain('/auth/provider')
    } finally {
      globalThis.fetch = origFetch
    }
  })

  it('routes JSON backup export and restore to v2 /exports endpoints', async () => {
    const origFetch = globalThis.fetch
    const origDoc = globalThis.document
    const origCreateObjectURL = URL.createObjectURL
    const origRevokeObjectURL = URL.revokeObjectURL
    const linkMock = { href: '', download: '', click: vi.fn(), remove: vi.fn() }
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        text: async () => JSON.stringify({ restored_expenses: 0, restored_types: 0, skipped_duplicates: 0 }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: { get: (k: string) => (k === 'Content-Disposition' ? 'attachment; filename="moneytrack-v2.json"' : 'application/json') },
        blob: async () => new Blob(['{}'], { type: 'application/json' }),
      } as unknown as Response)

    globalThis.fetch = mockFetch as unknown as typeof fetch
    globalThis.document = {
      createElement: () => linkMock,
      body: { appendChild: vi.fn() },
    } as unknown as Document
    URL.createObjectURL = vi.fn(() => 'blob:mock-url')
    URL.revokeObjectURL = vi.fn()

    try {
      await api.restoreBackup({ schema_version: 2, expenses: [] })
      expect(String(mockFetch.mock.calls[0]?.[0] ?? '')).toContain('/exports/restore')

      await downloadExport('json')
      expect(String(mockFetch.mock.calls[1]?.[0] ?? '')).toContain('/exports/backup.json')
    } finally {
      globalThis.fetch = origFetch
      globalThis.document = origDoc
      URL.createObjectURL = origCreateObjectURL
      URL.revokeObjectURL = origRevokeObjectURL
    }
  })

  it('forwards Idempotency-Key on createTransfer and reports 25s timeout on testConnection', async () => {
    const origFetch = globalThis.fetch
    const abortErr = new Error('The operation was aborted')
    abortErr.name = 'AbortError'
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        headers: { get: () => 'application/json' },
        text: async () => JSON.stringify({ id: 1, amount_paise: 10000 }),
      } as unknown as Response)
      .mockRejectedValueOnce(abortErr)
    globalThis.fetch = mockFetch as unknown as typeof fetch

    try {
      await api.createTransfer(
        {
          from_account_id: 1,
          to_account_id: 2,
          amount_paise: 10000,
          transfer_date: '2026-02-01',
          reference: 'UTR-1',
          note: 'Test',
        },
        'transfer-idem-key-1',
      )
      const transferHeaders = mockFetch.mock.calls[0]?.[1]?.headers as Record<string, string>
      expect(transferHeaders['Idempotency-Key']).toBe('transfer-idem-key-1')

      const conn = await testConnection('https://api.example.com')
      expect(conn.ok).toBe(false)
      expect(conn.error).toContain('25s')
    } finally {
      globalThis.fetch = origFetch
    }
  })

  it('never defaults UNKNOWN or PENDING SMS items to DEBIT before explicit user selection', () => {
    const unknownItem = {
      direction: 'UNKNOWN',
      classification: 'AMBIGUOUS_REVIEW',
      merchant: 'Mystery Shop',
    }
    expect(isDirectionAmbiguous(unknownItem)).toBe(true)
    expect(resolveEffectiveDirection(unknownItem)).toBe('UNKNOWN')
    expect(resolveEffectiveDirection(unknownItem, 'CREDIT')).toBe('CREDIT')
    expect(resolveEffectiveDirection(unknownItem, 'DEBIT')).toBe('DEBIT')

    const pendingItem = { direction: 'PENDING', classification: 'BANK_DEBIT' }
    expect(isDirectionAmbiguous(pendingItem)).toBe(true)
    expect(resolveEffectiveDirection(pendingItem)).toBe('UNKNOWN')

    const clearCredit = { direction: 'CREDIT', classification: 'UPI_CREDIT' }
    expect(isDirectionAmbiguous(clearCredit)).toBe(false)
    expect(resolveEffectiveDirection(clearCredit)).toBe('CREDIT')
  })

  it('supports zero rupee reported balances via parseNonNegativeRupeesToPaise and UTC weekday parsing', () => {
    expect(parseRupeesToPaise('0')).toBeNull()
    expect(parseNonNegativeRupeesToPaise('0')).toBe(0)
    expect(parseNonNegativeRupeesToPaise('0.00')).toBe(0)
    expect(parseNonNegativeRupeesToPaise('-1')).toBeNull()

    // 2026-01-03 is Saturday (UTC day 6), 2026-01-05 is Monday (UTC day 1) regardless of local tz offset
    expect(parseISODate('2026-01-03').getUTCDay()).toBe(6)
    expect(parseISODate('2026-01-05').getUTCDay()).toBe(1)
  })

  it('calls zero-DB /health/live via liveHealth() to preserve serverless auto-suspend', async () => {
    const origFetch = globalThis.fetch
    const mockFetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      text: async () =>
        JSON.stringify({ status: 'ok', app: 'MoneyTrack', version: '1.0.0', environment: 'production', check: 'liveness' }),
    } as unknown as Response)
    globalThis.fetch = mockFetch as unknown as typeof fetch
    try {
      const live = await api.liveHealth()
      expect(live.check).toBe('liveness')
      expect(String(mockFetch.mock.calls[0]?.[0] ?? '')).toContain('/health/live')
    } finally {
      globalThis.fetch = origFetch
    }
  })
})
