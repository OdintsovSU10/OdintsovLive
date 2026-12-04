import { useEffect, useState } from 'react'
import { COINGECKO_API, fetchJson, isRecord } from './api'
import { isCoin, type ICoin } from './coins'

const DEBOUNCE_MS = 300
const MIN_QUERY_LENGTH = 2
const MAX_RESULTS = 15

export interface ISearchCoin extends ICoin {
  /** Место по капитализации; null — не указано */
  rank: number | null
}

export const searchCoins = async (query: string, signal?: AbortSignal): Promise<ISearchCoin[]> => {
  const payload = await fetchJson<{ coins?: unknown[] }>(`${COINGECKO_API}/search?query=${encodeURIComponent(query)}`, signal)
  const coins: ISearchCoin[] = []

  for (const item of payload.coins ?? []) {
    if (!isRecord(item)) continue
    const coin = { id: item.id, symbol: item.symbol, name: item.name, thumb: typeof item.thumb === 'string' ? item.thumb : '' }
    if (!isCoin(coin)) continue
    coins.push({ ...coin, rank: typeof item.market_cap_rank === 'number' ? item.market_cap_rank : null })
  }

  return coins.slice(0, MAX_RESULTS)
}

interface ISearchState {
  query: string
  results: ISearchCoin[]
  failed: boolean
}

/** Поиск монет CoinGecko: от 2 символов, с задержкой 300 мс; пустой запрос — пустой результат */
export const useCoinSearch = (rawQuery: string) => {
  const query = rawQuery.trim()
  const [state, setState] = useState<ISearchState | null>(null)
  const active = query.length >= MIN_QUERY_LENGTH

  useEffect(() => {
    if (!active) return undefined
    const controller = new AbortController()

    const timer = window.setTimeout(() => {
      searchCoins(query, controller.signal)
        .then(results => setState({ query, results, failed: false }))
        .catch(() => {
          if (!controller.signal.aborted) setState({ query, results: [], failed: true })
        })
    }, DEBOUNCE_MS)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [active, query])

  const ready = active && state?.query === query
  return {
    active,
    loading: active && !ready,
    results: ready ? state.results : [],
    failed: ready && state.failed
  }
}
