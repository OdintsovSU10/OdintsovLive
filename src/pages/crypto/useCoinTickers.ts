import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { COINGECKO_API, REFRESH_MS, fetchJson, isRecord } from './api'
import { readJson, writeJson } from './storage'

const CACHE_KEY = 'crypto-tickers-v1'

/** change24h — доля: 0.012 = +1,2% */
export interface ITicker {
  usd: number
  change24h: number
}

/** В кэше изменение хранится в процентах, как отдаёт CoinGecko */
interface ICacheEntry {
  usd: number
  change24h: number
  fetchedAt: number
}

type TickerCache = Record<string, ICacheEntry>

const isPositive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0

const readCache = (): TickerCache => {
  const stored = readJson(CACHE_KEY)
  if (!isRecord(stored)) return {}

  const cache: TickerCache = {}
  for (const [id, entry] of Object.entries(stored)) {
    if (!isRecord(entry) || !isPositive(entry.usd) || typeof entry.fetchedAt !== 'number') continue
    const change = typeof entry.change24h === 'number' && Number.isFinite(entry.change24h) ? entry.change24h : 0
    cache[id] = { usd: entry.usd, change24h: change, fetchedAt: entry.fetchedAt }
  }
  return cache
}

const fetchTickers = async (ids: string[]): Promise<TickerCache> => {
  const url = `${COINGECKO_API}/simple/price?ids=${encodeURIComponent(ids.join(','))}&vs_currencies=usd&include_24hr_change=true`
  const payload = await fetchJson<Record<string, unknown>>(url)
  const fetchedAt = Date.now()
  const fresh: TickerCache = {}

  for (const id of ids) {
    const entry = payload[id]
    if (!isRecord(entry) || !isPositive(entry.usd)) continue
    const change = entry.usd_24h_change
    fresh[id] = { usd: entry.usd, change24h: typeof change === 'number' && Number.isFinite(change) ? change : 0, fetchedAt }
  }

  if (Object.keys(fresh).length === 0) throw new Error('CoinGecko: нет цен')
  return fresh
}

/** Цены и изменение за 24 часа одним запросом; кэш общий для страницы и тикера главной */
export function useCoinTickers(ids: readonly string[]) {
  const idsKey = ids.join(',')
  const [cache, setCache] = useState<TickerCache>(readCache)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const aliveRef = useRef(true)

  const load = useCallback(async () => {
    const wanted = idsKey ? idsKey.split(',') : []
    if (wanted.length === 0) return
    setLoading(true)

    try {
      const fresh = await fetchTickers(wanted)
      if (!aliveRef.current) return
      const merged = { ...readCache(), ...fresh }
      writeJson(CACHE_KEY, merged)
      setCache(merged)
      setError(false)
    } catch {
      // остаются последние известные значения
      if (aliveRef.current) setError(true)
    } finally {
      if (aliveRef.current) setLoading(false)
    }
  }, [idsKey])

  useEffect(() => {
    aliveRef.current = true
    void load()
    const timer = window.setInterval(() => void load(), REFRESH_MS)

    return () => {
      aliveRef.current = false
      window.clearInterval(timer)
    }
  }, [load])

  const tickers = useMemo(() => {
    const result: Record<string, ITicker> = {}
    for (const id of idsKey ? idsKey.split(',') : []) {
      const entry = cache[id]
      if (entry) result[id] = { usd: entry.usd, change24h: entry.change24h / 100 }
    }
    return result
  }, [cache, idsKey])

  const updatedAt = useMemo(
    () => Object.keys(tickers).reduce((latest, id) => Math.max(latest, cache[id]?.fetchedAt ?? 0), 0) || null,
    [tickers, cache]
  )

  return { tickers, updatedAt, loading, error, refresh: () => void load() }
}
