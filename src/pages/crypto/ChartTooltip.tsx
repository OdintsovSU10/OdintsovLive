import { useEffect, useRef, useState, type FC } from 'react'
import { usePlotArea } from 'recharts'
import type { IOverlayFlags } from './chartData'
import type { Interval } from './intervals'
import { useMediaQuery } from './useMediaQuery'
import { buildTooltipCard, type TooltipRow } from './tooltipCard'
import styles from './ChartTooltip.module.css'

/** Ширина карточки, px — совпадает с .card в CSS (на телефоне уже) */
const CARD_WIDTH = 190
const CARD_WIDTH_PHONE = 170
/** Отступ карточки от правого края графика: поле 8 + отступ 8 (совпадает с .right в CSS) */
const CARD_INSET_RIGHT = 16
const PLOT_MARGIN_RIGHT = 8
/** Касание: карточка уходит через столько мс без смены дня (палец отпущен — наведения уже нет) */
const TOUCH_HOLD_MS = 2500

interface IChartTooltipProps {
  rows: ReadonlyMap<string, TooltipRow>
  overlays: IOverlayFlags
  checkLabel: string | null
  interval: Interval
  /** Ниже приходят из recharts */
  active?: boolean
  label?: string | number
  coordinate?: { x: number; y: number }
}

/**
 * Карточка показаний, всегда в правом верхнем углу области построения. Обёртка recharts стоит в (0, 0) шириной
 * во весь график (100cqw), отступы задаёт CSS — карточка не следует за курсором и не прыгает.
 * Курсор прямо под карточкой (по X) — она остаётся на месте, но полупрозрачная: видно линии под ней.
 */
export const ChartTooltip: FC<IChartTooltipProps> = ({ rows, overlays, checkLabel, interval, active, label, coordinate }) => {
  const plot = usePlotArea()
  const phone = useMediaQuery('(max-width: 767px)')
  const touch = useMediaQuery('(pointer: coarse)')
  const [expired, setExpired] = useState(false)
  const anchorRef = useRef<HTMLDivElement>(null)
  const fingerDownRef = useRef(false)

  // Касание: пока палец на графике, карточка видна; после отпускания гаснет через 2,5 с
  useEffect(() => {
    const target = touch ? (anchorRef.current?.closest('.recharts-wrapper') ?? null) : null
    if (!target) return undefined

    let timer: number | null = null
    const cancel = () => {
      if (timer !== null) window.clearTimeout(timer)
      timer = null
    }
    const hold = () => {
      fingerDownRef.current = true
      cancel()
      setExpired(false)
    }
    const release = () => {
      fingerDownRef.current = false
      cancel()
      timer = window.setTimeout(() => setExpired(true), TOUCH_HOLD_MS)
    }

    target.addEventListener('touchstart', hold, { passive: true })
    target.addEventListener('touchmove', hold, { passive: true })
    target.addEventListener('touchend', release, { passive: true })
    target.addEventListener('touchcancel', release, { passive: true })
    return () => {
      cancel()
      target.removeEventListener('touchstart', hold)
      target.removeEventListener('touchmove', hold)
      target.removeEventListener('touchend', release)
      target.removeEventListener('touchcancel', release)
    }
  }, [touch])

  // Данные сменились при поднятом пальце (период, режим, обновление): индекс уже указывает на другой день
  useEffect(() => {
    if (touch && !fingerDownRef.current) setExpired(true)
  }, [touch, rows])

  const row = active && !expired && typeof label === 'string' ? rows.get(label) : undefined
  if (!row) return <div ref={anchorRef} />

  const cardWidth = phone ? CARD_WIDTH_PHONE : CARD_WIDTH
  const cardLeft = plot ? plot.x + plot.width + PLOT_MARGIN_RIGHT - CARD_INSET_RIGHT - cardWidth : Number.POSITIVE_INFINITY
  const covering = coordinate !== undefined && coordinate.x >= cardLeft
  const card = buildTooltipCard(row, overlays, checkLabel, interval)

  return (
    <div ref={anchorRef} className={styles.anchor}>
      <div className={`${styles.card} ${covering ? styles.covering : ''}`}>
        <div className={styles.date}>{card.title}</div>
        {card.sections.map(section => (
          <div key={section.heading ?? 'main'} className={styles.section}>
            {section.heading && <div className={styles.heading}>{section.heading}</div>}
            {section.items.map(item => (
              <div key={item.label} className={styles.item}>
                <span className={styles.label}>{item.label}</span>
                <span
                  className={`${styles.value} ${item.tone === 'up' ? styles.up : ''} ${item.tone === 'down' ? styles.down : ''}`}
                >
                  {item.value}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
