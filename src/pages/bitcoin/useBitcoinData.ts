import { useCallback, useEffect, useState } from 'react'
import type { PricePoint } from './forecast'

const COINGECKO_URL = '/btc-api/coingecko/api/v3/coins/bitcoin/market_chart?vs_currency=usd&days=365'
const BINANCE_URL = '/btc-api/binance/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=365'
const CACHE_KEY = 'bitcoin-price-history-v1'
const CACHE_TTL_MS = 10 * 60 * 1000
const REFRESH_MS = 5 * 60 * 1000

interface CachePayload {
  fetchedAt: number
  points: PricePoint[]
  source?: string
}

interface HistoryResult {
  points: PricePoint[]
  source: string
}

interface CoinGeckoResponse {
  prices?: [number, number][]
}

type BinanceKline = [number, string, string, string, string, ...unknown[]]

const isPricePoint = (value: unknown): value is PricePoint => {
  if (typeof value !== 'object' || value === null) return false
  const point = value as Partial<PricePoint>
  return (
    typeof point.timestamp === 'number'
    && typeof point.price === 'number'
    && Number.isFinite(point.price)
    && point.price > 0
  )
}

const readCache = (): CachePayload | null => {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null

    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null

    const payload = parsed as Partial<CachePayload>
    if (typeof payload.fetchedAt !== 'number' || !Array.isArray(payload.points)) return null

    const points = payload.points.filter(isPricePoint)
    if (points.length === 0) return null

    return {
      fetchedAt: payload.fetchedAt,
      points,
      source: typeof payload.source === 'string' ? payload.source : undefined
    }
  } catch {
    return null
  }
}

const writeCache = (payload: CachePayload) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(payload))
  } catch {
    // localStorage может быть недоступен — данные просто не кэшируются
  }
}

const fetchJson = async <T,>(url: string): Promise<T> => {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return (await response.json()) as T
}

const aggregateDaily = (points: PricePoint[]): PricePoint[] => {
  const byDay = new Map<string, PricePoint>()

  for (const point of points) {
    if (!isPricePoint(point)) continue
    const day = new Date(point.timestamp).toISOString().slice(0, 10)
    byDay.set(day, point)
  }

  return [...byDay.values()].sort((a, b) => a.timestamp - b.timestamp)
}

const fetchCoinGecko = async (): Promise<PricePoint[]> => {
  const payload = await fetchJson<CoinGeckoResponse>(COINGECKO_URL)
  if (!payload.prices?.length) throw new Error('CoinGecko: empty response')

  return aggregateDaily(payload.prices.map(([timestamp, price]) => ({ timestamp, price })))
}

const fetchBinance = async (): Promise<PricePoint[]> => {
  const payload = await fetchJson<BinanceKline[]>(BINANCE_URL)
  return aggregateDaily(payload.map(row => ({ timestamp: row[0], price: Number(row[4]) })))
}

const fetchHistory = async (): Promise<HistoryResult> => {
  try {
    return { points: await fetchCoinGecko(), source: 'CoinGecko' }
  } catch {
    return { points: await fetchBinance(), source: 'Binance' }
  }
}

export function useBitcoinData() {
  const [points, setPoints] = useState<PricePoint[]>([])
  const [source, setSource] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [updatedAt, setUpdatedAt] = useState<number | null>(null)

  const load = useCallback(async (force: boolean) => {
    if (force) setRefreshing(true)
    else setLoading(true)
    setError(null)

    try {
      const cached = readCache()
      if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
        setPoints(cached.points)
        setSource(cached.source ?? null)
        setUpdatedAt(cached.fetchedAt)
        return
      }

      const result = await fetchHistory()
      const fetchedAt = Date.now()
      setPoints(result.points)
      setSource(result.source)
      setUpdatedAt(fetchedAt)
      writeCache({ fetchedAt, points: result.points, source: result.source })
    } catch {
      const cached = readCache()
      if (cached) {
        setPoints(cached.points)
        setSource(cached.source ?? null)
        setUpdatedAt(cached.fetchedAt)
        setError('Не удалось обновить данные — показан последний сохранённый курс.')
      } else {
        setError('Не удалось загрузить курс биткоина. Проверьте соединение и попробуйте ещё раз.')
      }
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void load(false)
    const timer = window.setInterval(() => void load(true), REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [load])

  return {
    points,
    source,
    loading,
    refreshing,
    error,
    updatedAt,
    refresh: () => void load(true)
  }
}
