import type { CSSProperties, FC } from 'react'
import { formatPrice } from './format'
import styles from './RangeBar.module.css'

interface IRangeBarProps {
  low: number
  high: number
  current: number
}

export const RangeBar: FC<IRangeBarProps> = ({ low, high, current }) => {
  const span = high - low
  const share = span > 0 ? Math.min(1, Math.max(0, (current - low) / span)) : 0.5
  const markerStyle: CSSProperties & Record<'--pos', string> = { '--pos': `${(share * 100).toFixed(1)}%` }

  return (
    <div className={styles.range} role="img" aria-label={`Диапазон 30 дней: ${formatPrice(low)} — ${formatPrice(high)}`}>
      <div className={styles.track}>
        <span className={styles.marker} style={markerStyle} />
      </div>
      <div className={styles.labels}>
        <span>мин 30 д · {formatPrice(low)}</span>
        <span>макс 30 д · {formatPrice(high)}</span>
      </div>
    </div>
  )
}
