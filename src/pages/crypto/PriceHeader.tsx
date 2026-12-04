import type { FC } from 'react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { formatPercent, formatPrice } from './format'
import styles from './PriceHeader.module.css'

interface IPriceHeaderProps {
  /** null — курса ещё нет */
  price: number | null
  change: number | null
  changeLabel: string
}

export const PriceHeader: FC<IPriceHeaderProps> = ({ price, change, changeLabel }) => {
  const tone = change !== null && change < 0 ? styles.negative : styles.positive

  return (
    <div className={styles.block}>
      <span className={styles.price}>{price === null ? '—' : formatPrice(price)}</span>
      {change !== null && (
        <span className={`${styles.change} ${tone}`}>
          {change >= 0 ? <ArrowUpRight size={16} aria-hidden="true" /> : <ArrowDownRight size={16} aria-hidden="true" />}
          {formatPercent(change)} {changeLabel}
        </span>
      )}
    </div>
  )
}
