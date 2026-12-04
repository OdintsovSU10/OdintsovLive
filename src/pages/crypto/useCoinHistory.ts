import { useCallback, useEffect, useRef, useState } from 'react'
import { CACHE_TTL_MS, COINGECKO_API, REFRESH_MS, fetchJson, isRecord } from './api'
import type { IVolumePoint, PricePoint } from './forecast'
import { readJson, writeJson } from './storage'

const CACHE_PREFIX = 'crypto-history-v1:'

interface IHistory {
  points: PricePoint[]
  volumes: IVolumePoint[]
}

interface ICachePayload extends IHistory {
  fetchedAt: number
}

/** Состояние помечено монетой: ответ или кэш другой монеты показывать нельзя */
interface IState {
  coinId: string
  history: IHistory | null
  loading: boolean
  refreshing: boolean
  error: string | null
  updatedAt: number | null
}

type RawSeries = [number, number][]

const NO_POINTS: PricePoint[] = []
const NO_VOLUMES: IVolumePoint[] = []

const isPricePoint = (value: unknown): value is PricePoint =>
  isRecord(value)
  && typeof value.timestamp === 'number'
  && typeof value.price === 'number'
  && Number.isFinite(value.price)
  && value.price > 0

const isVolumePoint = (value: unknown): value is IVolumePoint =>
  isRecord(value) && typeof value.timestamp === 'number' && typeof value.value === 'number' && Number.isFinite(value.value)

const readCache = (coinId: string): ICachePayload | null => {
  const stored = readJson(CACHE_PREFIX + coinId)
  if (!isRecord(stored) || typeof stored.fetchedAt !== 'number' || !Array.isArray(stored.points)) return null

  const points = stored.points.filter(isPricePoint)
  if (points.length === 0) return null
  const volumes = Array.isArray(stored.volumes) ? stored.volumes.filter(isVolumePoint) : NO_VOLUMES
  return { fetchedAt: stored.fetchedAt, points, volumes }
}

/** Последнее значение за каждые сутки UTC */
const aggregateDaily = <T extends { timestamp: number }>(items: T[]): T[] => {
  const byDay = new Map<string, T>()
  for (const item of items) byDay.set(new Date(item.timestamp).toISOString().slice(0, 10), item)
  return [...byDay.values()].sort((a, b) => a.timestamp - b.timestamp)
}

const fetchHistory = async (coinId: string): Promise<IHistory> => {
  const url = `${COINGECKO_API}/coins/${encodeURIComponent(coinId)}/market_chart?vs_currency=usd&days=365`
  const payload = await fetchJson<{ prices?: RawSeries; total_volumes?: RawSeries }>(url)
  if (!payload.prices?.length) throw new Error('CoinGecko: empty response')

  const points = aggregateDaily(payload.prices.map(([timestamp, price]) => ({ timestamp, price })).filter(isPricePoint))
  const volumes = aggregateDaily((payload.total_volumes ?? []).map(([timestamp, value]) => ({ timestamp, value })).filter(isVolumePoint))
  return { points, volumes }
}

const emptyState = (coinId: string): IState => ({
  coinId,
  history: null,
  loading: true,
  refreshing: false,
  error: null,
  updatedAt: null
})

/** История цены и объёма монеты за год (CoinGecko), кэш — на каждую монету */
export function useCoinHistory(coinId: string) {
  const [state, setState] = useState<IState>(() => emptyState(coinId))
  const coinRef = useRef(coinId)
  coinRef.current = coinId

  const load = useCallback(
    async (force: boolean) => {
      const cached = readCache(coinId)
      if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
        setState({ coinId, history: cached, loading: false, refreshing: false, error: null, updatedAt: cached.fetchedAt })
        return
      }

      setState(prev => {
        const same = prev.coinId === coinId && prev.history !== null
        const history = same ? prev.history : cached
        return {
          coinId,
          history,
          loading: history === null,
          refreshing: history !== null,
          error: null,
          updatedAt: same ? prev.updatedAt : (cached?.fetchedAt ?? null)
        }
      })

      try {
        const history = await fetchHistory(coinId)
        if (coinRef.current !== coinId) return
        const fetchedAt = Date.now()
        writeJson(CACHE_PREFIX + coinId, { fetchedAt, ...history })
        setState({ coinId, history, loading: false, refreshing: false, error: null, updatedAt: fetchedAt })
      } catch {
        if (coinRef.current !== coinId) return
        const fallback = readCache(coinId)
        setState({
          coinId,
          history: fallback,
          loading: false,
          refreshing: false,
          error: fallback
            ? 'Не удалось обновить данные — показан последний сохранённый курс.'
            : 'Не удалось загрузить курс. Проверьте соединение и попробуйте ещё раз.',
          updatedAt: fallback?.fetchedAt ?? null
        })
      }
    },
    [coinId]
  )

  useEffect(() => {
    void load(false)
    const timer = window.setInterval(() => void load(true), REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [load])

  const current = state.coinId === coinId ? state : emptyState(coinId)

  return {
    points: current.history?.points ?? NO_POINTS,
    volumes: current.history?.volumes ?? NO_VOLUMES,
    loading: current.loading,
    refreshing: current.refreshing,
    error: current.error,
    updatedAt: current.updatedAt,
    refresh: () => void load(true)
  }
}
