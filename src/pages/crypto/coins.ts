import { isRecord } from './api'

export interface ICoin {
  /** id CoinGecko */
  id: string
  symbol: string
  name: string
  /** Адрес иконки из поиска; в интерфейсе не используется — CSP не пускает внешние картинки */
  thumb: string
}

export const MAX_FAVORITES = 12
export const DEFAULT_COIN_ID = 'bitcoin'
export const FAVORITES_KEY = 'crypto-favorites-v1'
export const SELECTED_KEY = 'crypto-selected-v1'

const defaultCoin = (id: string, symbol: string, name: string): ICoin => ({ id, symbol, name, thumb: '' })

export const DEFAULT_FAVORITES: ICoin[] = [
  defaultCoin('bitcoin', 'BTC', 'Bitcoin'),
  defaultCoin('ethereum', 'ETH', 'Ethereum'),
  defaultCoin('the-open-network', 'TON', 'Toncoin'),
  defaultCoin('solana', 'SOL', 'Solana')
]

export const isCoin = (value: unknown): value is ICoin =>
  isRecord(value)
  && typeof value.id === 'string'
  && value.id !== ''
  && typeof value.symbol === 'string'
  && typeof value.name === 'string'
  && typeof value.thumb === 'string'

/** Пара Binance для монеты: ETH → ETHUSDT; null — символа нет */
export const binanceSymbol = (coin: ICoin): string | null => {
  const base = coin.symbol.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return base ? `${base}USDT` : null
}
