import type { FC } from 'react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import type { CursorReading } from './chartData'
import { formatDayFull, formatNumber, formatPercent, formatUsd } from './format'
import styles from './PriceHeader.module.css'

interface IPriceHeaderProps {
  price: number
  change: number
  changeLabel: string
  reading: CursorReading | null
}

const readingValue = (reading: CursorReading): number => {
  if (reading.kind === 'price') return reading.price
  if (reading.kind === 'forecast') return reading.median
  return reading.close
}

const readingCaption = (reading: CursorReading): { title: string; detail: string } => {
  const date = formatDayFull(reading.day)

  if (reading.kind === 'price') return { title: `${date} · курс`, detail: '' }
  if (reading.kind === 'forecast') {
    return {
      title: `${date} · медиана прогноза`,
      detail: `90%: ${formatUsd(reading.lower90)} — ${formatUsd(reading.upper90)}`
    }
  }
  return {
    title: `${date} · свеча`,
    detail: `O ${formatNumber(reading.open)} H ${formatNumber(reading.high)} L ${formatNumber(reading.low)} C ${formatNumber(reading.close)}`
  }
}

export const PriceHeader: FC<IPriceHeaderProps> = ({ price, change, changeLabel, reading }) => {
  const caption = reading ? readingCaption(reading) : null
  const tone = change >= 0 ? styles.positive : styles.negative

  return (
    <div className={styles.block} aria-live="off">
      <span className={styles.price}>{formatUsd(reading ? readingValue(reading) : price)}</span>
      <div className={styles.caption}>
        {caption ? (
          <>
            <span className={styles.title}>{caption.title}</span>
            <span className={styles.detail}>{caption.detail}</span>
          </>
        ) : (
          <span className={`${styles.change} ${tone}`}>
            {change >= 0 ? <ArrowUpRight size={18} aria-hidden="true" /> : <ArrowDownRight size={18} aria-hidden="true" />}
            {formatPercent(change)} {changeLabel}
          </span>
        )}
      </div>
    </div>
  )
}
