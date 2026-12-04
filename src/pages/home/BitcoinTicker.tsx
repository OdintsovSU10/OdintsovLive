import { useEffect, useState } from 'react'
import { Bitcoin } from 'lucide-react'
import { Link } from 'react-router-dom'

interface TickerPayload {
  usd: number
  change24h: number
}

const URL = '/btc-api/coingecko/api/v3/simple/price?ids=bitcoin&vs_currencies=usd&include_24hr_change=true'
const CACHE_KEY = 'bitcoin-ticker-v1'
const REFRESH_MS = 5 * 60 * 1000

interface CoinGeckoSimple {
  bitcoin?: {
    usd?: number
    usd_24h_change?: number
  }
}

const priceFormatter = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0
})

const readCache = (): TickerPayload | null => {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null

    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null

    const payload = parsed as Partial<TickerPayload>
    if (typeof payload.usd !== 'number' || !Number.isFinite(payload.usd) || payload.usd <= 0) return null

    return {
      usd: payload.usd,
      change24h: typeof payload.change24h === 'number' && Number.isFinite(payload.change24h) ? payload.change24h : 0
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

export function BitcoinTicker() {
  const [data, setData] = useState<TickerPayload | null>(() => readCache())

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const response = await fetch(URL)
        if (!response.ok) throw new Error(`HTTP ${response.status}`)

        const payload = (await response.json()) as CoinGeckoSimple
        const usd = payload.bitcoin?.usd
        if (typeof usd !== 'number' || !Number.isFinite(usd) || usd <= 0) return

        const next: TickerPayload = {
          usd,
          change24h: typeof payload.bitcoin?.usd_24h_change === 'number' ? payload.bitcoin.usd_24h_change : 0
        }
        if (cancelled) return
        setData(next)
        writeCache(next)
      } catch {
        // оставляем последнее известное значение
      }
    }

    void load()
    const timer = window.setInterval(() => void load(), REFRESH_MS)

    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])

  if (!data) return null

  const change = data.change24h
  const changeLabel = `${change > 0 ? '+' : ''}${change.toFixed(1)}%`

  return (
    <Link className="home-btc" to="/bitcoin" aria-label="Курс биткоина, открыть график">
      <Bitcoin size={16} aria-hidden="true" />
      <span className="home-btc-price">{priceFormatter.format(data.usd)}</span>
      <span className={`home-btc-change ${change >= 0 ? 'up' : 'down'}`}>{changeLabel}</span>
    </Link>
  )
}
