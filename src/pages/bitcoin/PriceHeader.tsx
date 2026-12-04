import type { FC } from 'react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import type { CursorReading } from './chartData'
import { formatDayFull, formatNumber, formatPercent, formatUsd, formatVolume } from './format'
import styles from './PriceHeader.module.css'

interface IPriceHeaderProps {
  price: number
  change: number
  changeLabel: string
  reading: CursorReading | null
  /** SMA 50 включена на графике — показывать её в показаниях курсора */
  showSma50: boolean
}

interface IReadingCaption {
  title: string
  lines: string[]
}

const readingValue = (reading: CursorReading): number => {
  if (reading.kind === 'price') return reading.price
  if (reading.kind === 'forecast') return reading.median
  return reading.close
}

const changeToPrev = (value: number, prev: number | undefined, label: string): string[] =>
  prev && prev > 0 ? [`${formatPercent(value / prev - 1)} ${label}`] : []

const readingCaption = (reading: CursorReading, showSma50: boolean): IReadingCaption => {
  const date = formatDayFull(reading.day)

  if (reading.kind === 'price') {
    const sma = showSma50 && reading.sma50 !== undefined ? [`SMA 50: ${formatUsd(reading.sma50)}`] : []
    return {
      title: `${date} · курс`,
      lines: [...changeToPrev(reading.price, reading.prev, 'к пред. дню'), ...sma]
    }
  }

  if (reading.kind === 'forecast') {
    return {
      title: `${date} · прогноз, медиана`,
      lines: [
        `50%: ${formatUsd(reading.lower50)} — ${formatUsd(reading.upper50)}`,
        `90%: ${formatUsd(reading.lower90)} — ${formatUsd(reading.upper90)}`
      ]
    }
  }

  const change = changeToPrev(reading.close, reading.prev, 'к пред. закрытию')
  const volume = reading.volume !== undefined ? [`объём ${formatVolume(reading.volume)}`] : []
  return {
    title: `${date} · свеча`,
    lines: [
      `O ${formatNumber(reading.open)}  H ${formatNumber(reading.high)}  L ${formatNumber(reading.low)}  C ${formatNumber(reading.close)}`,
      [...change, ...volume].join(' · ')
    ]
  }
}

export const PriceHeader: FC<IPriceHeaderProps> = ({ price, change, changeLabel, reading, showSma50 }) => {
  const caption = reading ? readingCaption(reading, showSma50) : null
  const tone = change >= 0 ? styles.positive : styles.negative

  return (
    <div className={styles.block} aria-live="off">
      <span className={styles.price}>{formatUsd(reading ? readingValue(reading) : price)}</span>
      <div className={styles.caption}>
        {caption ? (
          <>
            <span className={styles.title}>{caption.title}</span>
            {caption.lines.map(line => (
              <span key={line} className={styles.detail}>{line}</span>
            ))}
          </>
        ) : (
          <span className={`${styles.change} ${tone}`}>
            {change >= 0 ? <ArrowUpRight size={16} aria-hidden="true" /> : <ArrowDownRight size={16} aria-hidden="true" />}
            {formatPercent(change)} {changeLabel}
          </span>
        )}
      </div>
    </div>
  )
}
