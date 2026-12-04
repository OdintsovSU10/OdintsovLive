import { useCallback, useEffect, useRef, useState } from 'react'

const COINGECKO_URL = '/btc-api/coingecko/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=true'
const BINANCE_URL = '/btc-api/binance/api/v3/ticker/24hr?symbol=BTCUSDT'
const CACHE_KEY = 'bitcoin-ticker-v1'
const REFRESH_MS = 5 * 60 * 1000

/** В кэше изменение хранится в процентах — формат прежний, старые записи остаются валидными */
interface TickerPayload {
  usd: number
  change24h: number
  fetchedAt?: number
}

interface CoinGeckoSimple {
  bitcoin?: {
    usd?: number
    usd_24h_change?: number
  }
}

interface Binance24h {
  lastPrice?: string
  priceChangePercent?: string
}

const isPositive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0

const readCache = (): TickerPayload | null => {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null

    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null

    const payload = parsed as Partial<TickerPayload>
    if (!isPositive(payload.usd)) return null

    return {
      usd: payload.usd,
      change24h: typeof payload.change24h === 'number' && Number.isFinite(payload.change24h) ? payload.change24h : 0,
      fetchedAt: typeof payload.fetchedAt === 'number' ? payload.fetchedAt : undefined
    }
  } catch {
    return null
  }
}

const writeCache = (payload: TickerPayload) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(payload))
  } catch {
    // localStorage может быть недоступен — тикер просто не кэшируется
  }
}

const fetchJson = async <T,>(url: string): Promise<T> => {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return (await response.json()) as T
}

const fetchCoinGecko = async (): Promise<TickerPayload> => {
  const payload = await fetchJson<CoinGeckoSimple>(COINGECKO_URL)
  const usd = payload.bitcoin?.usd
  if (!isPositive(usd)) throw new Error('CoinGecko: нет цены')

  const change = payload.bitcoin?.usd_24h_change
  return { usd, change24h: typeof change === 'number' && Number.isFinite(change) ? change : 0 }
}

const fetchBinance = async (): Promise<TickerPayload> => {
  const payload = await fetchJson<Binance24h>(BINANCE_URL)
  const usd = Number(payload.lastPrice)
  if (!isPositive(usd)) throw new Error('Binance: нет цены')

  const change = Number(payload.priceChangePercent)
  return { usd, change24h: Number.isFinite(change) ? change : 0 }
}

/** Курс BTC/USD и изменение за 24 часа (change24h — доля, 0.012 = +1,2%) */
export function useBitcoinTicker() {
  const [data, setData] = useState<TickerPayload | null>(() => readCache())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const aliveRef = useRef(true)

  const load = useCallback(async () => {
    setLoading(true)

    try {
      let next: TickerPayload
      try {
        next = await fetchCoinGecko()
      } catch {
        next = await fetchBinance()
      }

      const payload: TickerPayload = { ...next, fetchedAt: Date.now() }
      if (!aliveRef.current) return
      setData(payload)
      setError(false)
      writeCache(payload)
    } catch {
      // оставляем последнее известное значение
      if (aliveRef.current) setError(true)
    } finally {
      if (aliveRef.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    aliveRef.current = true
    void load()
    const timer = window.setInterval(() => void load(), REFRESH_MS)

    return () => {
      aliveRef.current = false
      window.clearInterval(timer)
    }
  }, [load])

  return {
    price: data?.usd ?? null,
    change24h: data ? data.change24h / 100 : null,
    updatedAt: data?.fetchedAt ?? null,
    loading,
    error,
    refresh: () => void load()
  }
}
