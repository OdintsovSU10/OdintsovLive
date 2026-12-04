import { useEffect, useState } from 'react'

export interface Candle {
  timestamp: number
  open: number
  high: number
  low: number
  close: number
  /** Объём в BTC (kline[5]) */
  volume: number
  /** Объём в USDT (kline[7]) */
  quoteVolume: number
}

const BINANCE_URL = '/btc-api/binance/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=400'
const CACHE_KEY = 'bitcoin-candles-v2'
const CACHE_TTL_MS = 10 * 60 * 1000
const REFRESH_MS = 5 * 60 * 1000

type BinanceKline = [number, string, string, string, string, string, number, string, ...unknown[]]

interface CachePayload {
  fetchedAt: number
  candles: Candle[]
}

const isCandle = (value: unknown): value is Candle => {
  if (typeof value !== 'object' || value === null) return false
  const candle = value as Partial<Candle>
  return (
    typeof candle.timestamp === 'number'
    && typeof candle.open === 'number'
    && typeof candle.high === 'number'
    && typeof candle.low === 'number'
    && typeof candle.close === 'number'
    && typeof candle.volume === 'number'
    && typeof candle.quoteVolume === 'number'
    && candle.open > 0
    && candle.close > 0
    && candle.high >= candle.low
    && Number.isFinite(candle.volume)
    && Number.isFinite(candle.quoteVolume)
  )
}

const readCache = (): CachePayload | null => {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null

    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null

    const payload = parsed as Partial<CachePayload>
    if (typeof payload.fetchedAt !== 'number' || !Array.isArray(payload.candles)) return null

    const candles = payload.candles.filter(isCandle)
    if (candles.length === 0) return null

    return { fetchedAt: payload.fetchedAt, candles }
  } catch {
    return null
  }
}

const writeCache = (payload: CachePayload) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(payload))
  } catch {
    // localStorage может быть недоступен — свечи просто не кэшируются
  }
}

const fetchCandles = async (): Promise<Candle[]> => {
  const response = await fetch(BINANCE_URL)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)

  const payload = (await response.json()) as BinanceKline[]
  const candles = payload.map(row => ({
    timestamp: row[0],
    open: Number(row[1]),
    high: Number(row[2]),
    low: Number(row[3]),
    close: Number(row[4]),
    volume: Number(row[5]),
    quoteVolume: Number(row[7])
  }))

  return candles.filter(isCandle)
}

export function useBitcoinCandles() {
  const [candles, setCandles] = useState<Candle[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    const load = async (force: boolean) => {
      const cached = readCache()
      if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
        setCandles(cached.candles)
        setLoading(false)
        return
      }

      setLoading(true)
      setError(null)

      try {
        const next = await fetchCandles()
        if (cancelled) return
        const fetchedAt = Date.now()
        setCandles(next)
        writeCache({ fetchedAt, candles: next })
      } catch {
        if (cancelled) return
        const fallback = readCache()
        if (fallback) {
          setCandles(fallback.candles)
          setError('Не удалось обновить свечи — показаны сохранённые данные.')
        } else {
          setError('Не удалось загрузить свечи.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load(false)
    const timer = window.setInterval(() => void load(true), REFRESH_MS)

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])

  return { candles, loading, error }
}
