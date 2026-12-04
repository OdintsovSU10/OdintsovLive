import { useEffect, useState } from 'react'
import { BINANCE_API, CACHE_TTL_MS, HttpError, REFRESH_MS, fetchJson, isRecord } from './api'
import { binanceSymbol, type ICoin } from './coins'
import { readJson, writeJson } from './storage'

export interface Candle {
  timestamp: number
  open: number
  high: number
  low: number
  close: number
}

export type CandlesStatus = 'loading' | 'ready' | 'unavailable' | 'error'

const CACHE_PREFIX = 'crypto-candles-v3:'
/** Допустимое расхождение закрытия свечи с ценой CoinGecko: больше — это другая монета с тем же тикером */
const MAX_PRICE_GAP = 0.05
const NO_CANDLES: Candle[] = []

type BinanceKline = [number, string, string, string, string, ...unknown[]]

interface ICachePayload {
  fetchedAt: number
  candles: Candle[]
}

/** Ответ Binance для конкретной монеты: пара есть (candles) или её нет (missing) */
interface IState {
  coinId: string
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

const readCache = (coinId: string): ICachePayload | null => {
  const stored = readJson(CACHE_PREFIX + coinId)
  if (!isRecord(stored) || typeof stored.fetchedAt !== 'number' || !Array.isArray(stored.candles)) return null

  const candles = stored.candles.filter(isCandle)
  return candles.length > 0 ? { fetchedAt: stored.fetchedAt, candles } : null
}

const fetchCandles = async (symbol: string): Promise<Candle[]> => {
  const payload = await fetchJson<BinanceKline[]>(`${BINANCE_API}/klines?symbol=${symbol}&interval=1d&limit=1000`)
  return payload
    .map(row => ({ timestamp: row[0], open: Number(row[1]), high: Number(row[2]), low: Number(row[3]), close: Number(row[4]) }))
    .filter(isCandle)
}

/**
 * Свечи Binance (пара <СИМВОЛ>USDT). Показываются только если пара есть и последнее закрытие
 * близко к цене CoinGecko (referencePrice) — защита от совпадения тикеров у разных монет.
 */
export function useCoinCandles(coin: ICoin, referencePrice: number | null) {
  const coinId = coin.id
  const symbol = binanceSymbol(coin)
  const [state, setState] = useState<IState | null>(null)

  useEffect(() => {
    if (!symbol) return undefined
    let cancelled = false

    const load = async (force: boolean) => {
      const cached = readCache(coinId)
      if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
        setState({ coinId, candles: cached.candles, missing: false, failed: false })
        return
      }

      try {
        const candles = await fetchCandles(symbol)
        if (cancelled) return
        writeJson(CACHE_PREFIX + coinId, { fetchedAt: Date.now(), candles })
        setState({ coinId, candles, missing: false, failed: false })
      } catch (error) {
        if (cancelled) return
        // 400 — такой пары на бирже нет; другие сбои — берём сохранённое
        const missing = error instanceof HttpError && error.status === 400
        const fallback = missing ? null : readCache(coinId)
        setState({ coinId, candles: fallback?.candles ?? NO_CANDLES, missing, failed: !missing && !fallback })
      }
    }

    void load(false)
    const timer = window.setInterval(() => void load(true), REFRESH_MS)

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [coinId, symbol])

  const result = (status: CandlesStatus, candles: Candle[] = NO_CANDLES) => ({ candles, status })

  if (!symbol) return result('unavailable')
  if (!state || state.coinId !== coinId) return result('loading')
  if (state.missing) return result('unavailable')
  if (state.failed) return result('error')

  const last = state.candles[state.candles.length - 1]
  if (!last) return result('unavailable')
  if (referencePrice === null) return result('loading')

  return Math.abs(last.close / referencePrice - 1) > MAX_PRICE_GAP ? result('unavailable') : result('ready', state.candles)
}
