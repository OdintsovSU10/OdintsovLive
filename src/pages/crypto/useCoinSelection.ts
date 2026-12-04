import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  DEFAULT_COIN_ID,
  DEFAULT_FAVORITES,
  FAVORITES_KEY,
  MAX_FAVORITES,
  SELECTED_KEY,
  isCoin,
  type ICoin
} from './coins'
import { readJson, writeJson } from './storage'
import { searchCoins } from './useCoinSearch'

const readFavorites = (): ICoin[] => {
  const stored = readJson(FAVORITES_KEY)
  return Array.isArray(stored) ? stored.filter(isCoin).slice(0, MAX_FAVORITES) : DEFAULT_FAVORITES
}

const readSelected = (): ICoin | null => {
  const stored = readJson(SELECTED_KEY)
  return isCoin(stored) ? stored : null
}

/**
 * Выбранная монета (?coin=<id> → последняя выбранная → биткоин) и избранное.
 * Неизвестный id (ссылка без записи о монете) разрешается через поиск CoinGecko по точному совпадению.
 */
export const useCoinSelection = () => {
  const [params, setParams] = useSearchParams()
  const [favorites, setFavorites] = useState<ICoin[]>(readFavorites)
  const [lastSelected, setLastSelected] = useState<ICoin | null>(readSelected)
  const [resolved, setResolved] = useState<ICoin | null>(null)

  const coinId = params.get('coin') ?? lastSelected?.id ?? DEFAULT_COIN_ID

  const coin = useMemo<ICoin>(() => {
    const known = [...favorites, ...(lastSelected ? [lastSelected] : []), ...(resolved ? [resolved] : []), ...DEFAULT_FAVORITES]
    return known.find(item => item.id === coinId) ?? { id: coinId, symbol: '', name: coinId, thumb: '' }
  }, [coinId, favorites, lastSelected, resolved])

  useEffect(() => {
    if (coin.symbol) return undefined
    const controller = new AbortController()
    searchCoins(coinId, controller.signal)
      .then(found => {
        const match = found.find(item => item.id === coinId)
        if (match) setResolved({ id: match.id, symbol: match.symbol, name: match.name, thumb: match.thumb })
      })
      .catch(() => undefined)
    return () => controller.abort()
  }, [coin.symbol, coinId])

  useEffect(() => {
    if (coin.symbol) writeJson(SELECTED_KEY, coin)
  }, [coin])

  const selectCoin = useCallback(
    (next: ICoin) => {
      setLastSelected(next)
      setParams({ coin: next.id }, { replace: true })
    },
    [setParams]
  )

  const toggleFavorite = useCallback((target: ICoin) => {
    setFavorites(current => {
      const exists = current.some(item => item.id === target.id)
      if (!exists && current.length >= MAX_FAVORITES) return current
      const next = exists ? current.filter(item => item.id !== target.id) : [...current, target]
      writeJson(FAVORITES_KEY, next)
      return next
    })
  }, [])

  return { coin, favorites, selectCoin, toggleFavorite, canAddFavorite: favorites.length < MAX_FAVORITES }
}
