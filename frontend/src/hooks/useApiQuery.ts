import { useCallback, useEffect, useRef, useState } from 'react'

import { useRefreshVersion } from '@/providers/RefreshProvider'

interface CacheEntry {
  data: unknown
  expiry: number
  fetchedAt: number
}

/**
 * Module-level shared cache and in-flight deduplication map.
 * - Prevents duplicate concurrent API queries for identical keys.
 * - Exposes `isCached` and `lastUpdatedAt` so views distinguish
 *   cached snapshots (e.g. while backend/DB wakes) from live data.
 */
const apiCache: Map<string, CacheEntry> = new Map()
const inflightRequests: Map<string, Promise<unknown>> = new Map()
const CACHE_TTL_MS = 60_000

interface UseApiQueryResult<T> {
  data: T | null
  error: Error | null
  loading: boolean
  refreshing: boolean
  isCached: boolean
  lastUpdatedAt: number | null
  refetch: () => void
}

/**
 * Clears the entire API cache and in-flight registry.
 * Call on login, registration, logout, or auth revocation to prevent cross-user leakage.
 */
export function clearApiCache(): void {
  apiCache.clear()
  inflightRequests.clear()
}

export function useApiQuery<T>(
  key: unknown[],
  loader: () => Promise<T>,
  options: { enabled?: boolean; useCache?: boolean } = {},
): UseApiQueryResult<T> {
  const enabled = options.enabled ?? true
  const useCache = options.useCache ?? true
  const version = useRefreshVersion()
  const keyString = JSON.stringify(key)

  const initialCached = useCache ? apiCache.get(keyString) : undefined
  const [data, setData] = useState<T | null>(() =>
    initialCached ? (initialCached.data as T) : null,
  )
  const [error, setError] = useState<Error | null>(null)
  const [loading, setLoading] = useState(Boolean(enabled && !initialCached))
  const [refreshing, setRefreshing] = useState(false)
  const [isCached, setIsCached] = useState(Boolean(initialCached))
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(
    initialCached ? initialCached.fetchedAt : null,
  )
  const [localVersion, setLocalVersion] = useState(0)

  const loaderRef = useRef(loader)
  loaderRef.current = loader
  const previousKey = useRef<string | null>(null)
  const previousTrigger = useRef<{ version: number; localVersion: number } | null>(null)
  const hasData = useRef(Boolean(initialCached))

  const refetch = useCallback(() => setLocalVersion((current) => current + 1), [])

  useEffect(() => {
    if (!enabled) {
      setLoading(false)
      setRefreshing(false)
      return
    }

    const keyChanged = previousKey.current !== keyString
    const triggerChanged =
      previousTrigger.current !== null &&
      (previousTrigger.current.version !== version ||
        previousTrigger.current.localVersion !== localVersion)
    previousKey.current = keyString
    previousTrigger.current = { version, localVersion }

    let active = true
    const now = Date.now()
    const cached = useCache && !triggerChanged ? apiCache.get(keyString) : undefined
    const hasFreshCache = Boolean(cached && now < cached.expiry)

    if (cached && (hasFreshCache || keyChanged)) {
      hasData.current = true
      setData(cached.data as T)
      setError(null)
      setLoading(false)
      setRefreshing(true)
      setIsCached(true)
      setLastUpdatedAt(cached.fetchedAt)
    } else if (keyChanged) {
      hasData.current = false
      setData(null)
      setError(null)
      setLoading(true)
      setRefreshing(false)
      setIsCached(false)
      setLastUpdatedAt(null)
    } else if (hasData.current) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }

    // Deduplicate concurrent identical requests unless an explicit refetch triggered
    let pending = !triggerChanged ? (inflightRequests.get(keyString) as Promise<T> | undefined) : undefined
    if (!pending) {
      pending = Promise.resolve(loaderRef.current()).finally(() => {
        inflightRequests.delete(keyString)
      })
      inflightRequests.set(keyString, pending)
    }

    pending
      .then((result) => {
        const fetchedAt = Date.now()
        if (useCache) {
          apiCache.set(keyString, {
            data: result,
            expiry: fetchedAt + CACHE_TTL_MS,
            fetchedAt,
          })
        }
        if (!active) return
        hasData.current = true
        setData(result)
        setError(null)
        setIsCached(false)
        setLastUpdatedAt(fetchedAt)
      })
      .catch((caught: unknown) => {
        if (!active) return
        setError(caught instanceof Error ? caught : new Error('Request failed.'))
      })
      .finally(() => {
        if (!active) return
        setLoading(false)
        setRefreshing(false)
      })

    return () => {
      active = false
    }
  }, [enabled, keyString, localVersion, useCache, version])

  return { data, error, loading, refreshing, isCached, lastUpdatedAt, refetch }
}
