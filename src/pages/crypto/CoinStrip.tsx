import { useEffect, useRef, type FC } from 'react'
import { Plus } from 'lucide-react'
import type { ICoin } from './coins'
import { formatPercent, formatPrice } from './format'
import type { ITicker } from './useCoinTickers'
import styles from './CoinStrip.module.css'

interface ICoinStripProps {
  coins: ICoin[]
  selectedId: string
  tickers: Record<string, ITicker>
  onSelect: (coin: ICoin) => void
  onAdd: () => void
}

const EDGE_PX = 8

export const CoinStrip: FC<ICoinStripProps> = ({ coins, selectedId, tickers, onSelect, onAdd }) => {
  const stripRef = useRef<HTMLDivElement>(null)

  // Активная монета всегда в поле зрения; прокручиваем только саму полосу, не страницу
  useEffect(() => {
    const strip = stripRef.current
    const active = strip?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!strip || !active) return
    const bounds = strip.getBoundingClientRect()
    const chip = active.getBoundingClientRect()
    if (chip.left < bounds.left) strip.scrollLeft += chip.left - bounds.left - EDGE_PX
    else if (chip.right > bounds.right) strip.scrollLeft += chip.right - bounds.right + EDGE_PX
  }, [selectedId, coins.length])

  return (
    <div ref={stripRef} className={styles.strip} role="group" aria-label="Монеты">
      {coins.map(coin => {
        const ticker = tickers[coin.id]
        const selected = coin.id === selectedId
        const tone = ticker && ticker.change24h < 0 ? styles.negative : styles.positive

        return (
          <button
            key={coin.id}
            type="button"
            className={`${styles.chip} ${selected ? styles.chipOn : ''}`}
            aria-pressed={selected}
            title={coin.name}
            onClick={() => onSelect(coin)}
          >
            <span className={styles.top}>
              <span className={styles.symbol}>{coin.symbol}</span>
              {ticker && <span className={`${styles.change} ${tone}`}>{formatPercent(ticker.change24h)}</span>}
            </span>
            <span className={styles.price}>{ticker ? formatPrice(ticker.usd) : '—'}</span>
          </button>
        )
      })}
      <button type="button" className={styles.add} onClick={onAdd} aria-label="Добавить монету">
        <Plus size={20} />
      </button>
    </div>
  )
}
