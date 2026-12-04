import { useCallback, useEffect, useRef, useState } from 'react'
import { BINANCE_API, HttpError, fetchJson, isRecord } from './api'
import { binanceSymbol, type ICoin } from './coins'
import { INTERVAL_CONFIG, type Interval } from './intervals'
import { readJson, writeJson } from './storage'

export interface Candle {
  timestamp: number
  open: number
  high: number
  low: number
  close: number
  /** Объём свечи в долларах (quote volume Binance); в кэше старых версий его нет */
  volume?: number
}

export type CandlesStatus = 'loading' | 'ready' | 'unavailable' | 'error'

const CACHE_PREFIX = 'crypto-candles-v3:'
/** Допустимое расхождение закрытия свечи с ценой CoinGecko: больше — это другая монета с тем же тикером */
const MAX_PRICE_GAP = 0.05
const NO_CANDLES: Candle[] = []

/** [время, open, high, low, close, объём монеты, время закрытия, объём в долларах, …] */
type BinanceKline = [number, string, string, string, string, string, number, string, ...unknown[]]

interface ICachePayload {
  fetchedAt: number
  candles: Candle[]
}

/** Ответ Binance для конкретной монеты: пара есть (candles) или её нет (missing) */
interface IState {
  coinId: string
  interval: Interval
  candles: Candle[]
  missing: boolean
  failed: boolean
}

const isCandle = (value: unknown): value is Candle =>
  isRecord(value)
  && typeof value.timestamp === 'number'
  && typeof value.open === 'number'
  && typeof value.high === 'number'
  && typeof value.low === 'number'
  && typeof value.close === 'number'
  && value.open > 0
  && value.close > 0
  && value.high >= value.low

/** Дневной ключ прежний; внутридневные — отдельный ключ на монету и интервал */
const cacheKey = (coinId: string, interval: Interval) =>
  interval === '1d' ? CACHE_PREFIX + coinId : `${CACHE_PREFIX}${coinId}:${interval}`

const readCache = (coinId: string, interval: Interval): ICachePayload | null => {
  const stored = readJson(cacheKey(coinId, interval))
  if (!isRecord(stored) || typeof stored.fetchedAt !== 'number' || !Array.isArray(stored.candles)) return null

  const candles = stored.candles.filter(isCandle)
  return candles.length > 0 ? { fetchedAt: stored.fetchedAt, candles } : null
}

const fetchCandles = async (symbol: string, interval: Interval): Promise<Candle[]> => {
  const payload = await fetchJson<BinanceKline[]>(`${BINANCE_API}/klines?symbol=${symbol}&interval=${interval}&limit=1000`)
  return payload
    .map(row => ({
      timestamp: row[0],
      open: Number(row[1]),
      high: Number(row[2]),
      low: Number(row[3]),
      close: Number(row[4]),
      volume: Number(row[7])
    }))
    .filter(isCandle)
}

/**
 * Свечи Binance (пара <СИМВОЛ>USDT). Дневные показываются только если пара есть и последнее закрытие
 * близко к цене CoinGecko (referencePrice) — защита от совпадения тикеров у разных монет.
 * Внутридневные (1ч, 5м) запрашиваются, когда это уже проверено по дневным: сверки с ценой нет,
 * обновляются только пока вкладка видима. interval = null — хук простаивает.
 */
export function useCoinCandles(coin: ICoin, referencePrice: number | null, interval: Interval | null) {
  const coinId = coin.id
  const symbol = binanceSymbol(coin)
  const [state, setState] = useState<IState | null>(null)
  const reloadRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (!symbol || !interval) return undefined
    let cancelled = false
    const { cacheTtlMs, refreshMs } = INTERVAL_CONFIG[interval]
    const intraday = interval !== '1d'

    const load = async (force: boolean) => {
      const cached = readCache(coinId, interval)
      if (!force && cached && Date.now() - cached.fetchedAt < cacheTtlMs) {
        setState({ coinId, interval, candles: cached.candles, missing: false, failed: false })
        return
      }

      try {
        const candles = await fetchCandles(symbol, interval)
        if (cancelled) return
        writeJson(cacheKey(coinId, interval), { fetchedAt: Date.now(), candles })
        setState({ coinId, interval, candles, missing: false, failed: false })
      } catch (error) {
        if (cancelled) return
        // 400 — такой пары на бирже нет; другие сбои — берём сохранённое
        const missing = error instanceof HttpError && error.status === 400
        const fallback = missing ? null : readCache(coinId, interval)
        setState({ coinId, interval, candles: fallback?.candles ?? NO_CANDLES, missing, failed: !missing && !fallback })
      }
    }

    const visible = () => !intraday || document.visibilityState === 'visible'
    const onVisibility = () => {
      if (intraday && visible()) void load(false)
    }

    void load(false)
    reloadRef.current = () => void load(true)
    const timer = window.setInterval(() => {
      if (visible()) void load(true)
    }, refreshMs)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      cancelled = true
      reloadRef.current = null
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [coinId, symbol, interval])

  const refresh = useCallback(() => reloadRef.current?.(), [])
  const result = (status: CandlesStatus, candles: Candle[] = NO_CANDLES) => ({ candles, status, refresh })

  if (!symbol || !interval) return result('unavailable')
  if (!state || state.coinId !== coinId || state.interval !== interval) return result('loading')
  if (state.missing) return result('unavailable')
  if (state.failed) return result('error')

  const last = state.candles[state.candles.length - 1]
  if (!last) return result('unavailable')
  if (interval !== '1d') return result('ready', state.candles)
  if (referencePrice === null) return result('loading')

  return Math.abs(last.close / referencePrice - 1) > MAX_PRICE_GAP ? result('unavailable') : result('ready', state.candles)
}
