import type { FC } from 'react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import type { CursorReading } from './chartData'
import { formatDayFull, formatPercent, formatPlain, formatPrice, formatVolume } from './format'
import styles from './PriceHeader.module.css'

interface IPriceHeaderProps {
  /** null — курса ещё нет */
  price: number | null
  change: number | null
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

/** Неразрывно: строка переносится только между группами, не внутри «O 98 123» */
const joinNb = (...parts: string[]) => parts.join('\u00A0')

const changeToPrev = (value: number, prev: number | undefined, label: string): string[] =>
  prev && prev > 0 ? [`${formatPercent(value / prev - 1)} ${label}`] : []

const readingCaption = (reading: CursorReading, showSma50: boolean): IReadingCaption => {
  const date = formatDayFull(reading.day)

  if (reading.kind === 'price') {
    const sma = showSma50 && reading.sma50 !== undefined ? [joinNb('SMA 50:', formatPrice(reading.sma50))] : []
    return {
      title: `${date} · курс`,
      lines: [...changeToPrev(reading.price, reading.prev, 'к пред. дню'), ...sma]
    }
  }

  if (reading.kind === 'forecast') {
    return {
      title: `${date} · прогноз, медиана`,
      lines: [
        joinNb('50%:', formatPrice(reading.lower50), '—', formatPrice(reading.upper50)),
        joinNb('90%:', formatPrice(reading.lower90), '—', formatPrice(reading.upper90))
      ]
    }
  }

  const change = changeToPrev(reading.close, reading.prev, 'к пред. закрытию')
  const volume = reading.volume !== undefined ? [`объём ${formatVolume(reading.volume)}`] : []
  return {
    title: `${date} · свеча`,
    lines: [
      [
        joinNb('O', formatPlain(reading.open)),
        joinNb('H', formatPlain(reading.high)),
        joinNb('L', formatPlain(reading.low)),
        joinNb('C', formatPlain(reading.close))
      ].join(' '),
      [...change, ...volume].join(' · ')
    ]
  }
}

export const PriceHeader: FC<IPriceHeaderProps> = ({ price, change, changeLabel, reading, showSma50 }) => {
  const caption = reading ? readingCaption(reading, showSma50) : null
  const tone = change !== null && change < 0 ? styles.negative : styles.positive
  const shown = reading ? readingValue(reading) : price

  return (
    <div className={styles.block} aria-live="off">
      <span className={styles.price}>{shown === null ? '—' : formatPrice(shown)}</span>
      <div className={styles.caption}>
        {caption ? (
          <>
            <span className={styles.title}>{caption.title}</span>
            {caption.lines.map(line => (
              <span key={line} className={styles.detail}>{line}</span>
            ))}
          </>
        ) : (
          change !== null && (
            <span className={`${styles.change} ${tone}`}>
              {change >= 0 ? <ArrowUpRight size={16} aria-hidden="true" /> : <ArrowDownRight size={16} aria-hidden="true" />}
              {formatPercent(change)} {changeLabel}
            </span>
          )
        )}
      </div>
    </div>
  )
}
