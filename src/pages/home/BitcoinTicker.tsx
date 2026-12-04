import { Bitcoin } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useCoinTickers } from '../crypto/useCoinTickers'

const BITCOIN_IDS = ['bitcoin']

const priceFormatter = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0
})

export function BitcoinTicker() {
  const { tickers } = useCoinTickers(BITCOIN_IDS)
  const quote = tickers.bitcoin

  if (!quote) return null

  const change = quote.change24h * 100
  const changeLabel = `${change > 0 ? '+' : ''}${change.toFixed(1)}%`

  return (
    <Link className="home-btc" to="/crypto?coin=bitcoin" aria-label="Курс биткоина, открыть график">
      <Bitcoin size={16} aria-hidden="true" />
      <span className="home-btc-price">{priceFormatter.format(quote.usd)}</span>
      <span className={`home-btc-change ${change >= 0 ? 'up' : 'down'}`}>{changeLabel}</span>
    </Link>
  )
}
