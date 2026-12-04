import { useEffect, useRef, useState, type FC } from 'react'
import { usePlotArea } from 'recharts'
import type { IOverlayFlags } from './chartData'
import { useMediaQuery } from './useMediaQuery'
import { buildTooltipCard, type TooltipRow } from './tooltipCard'
import styles from './ChartTooltip.module.css'

/** Ширина карточки, px — совпадает с .card в CSS (на телефоне уже) */
const CARD_WIDTH = 190
const CARD_WIDTH_PHONE = 170
/** Карточка с этой стороны закрыла бы точку под курсором — переезжает на противоположную */
const FLIP_FRACTION = 0.65
const FLIP_FRACTION_NARROW = 0.5
const NARROW_PLOT_PX = 520
/** Касание: карточка уходит через столько мс без смены дня (палец отпущен — наведения уже нет) */
const TOUCH_HOLD_MS = 2500

interface IChartTooltipProps {
  rows: ReadonlyMap<string, TooltipRow>
  overlays: IOverlayFlags
  checkLabel: string | null
  /** Ниже приходят из recharts */
  active?: boolean
  label?: string | number
  coordinate?: { x: number; y: number }
}

/**
 * Карточка показаний, закреплённая в углу области построения. Обёртка recharts стоит в (0, 0) шириной
 * во весь график (100cqw), сторону и отступы задаёт CSS — карточка не следует за курсором и не прыгает.
 */
export const ChartTooltip: FC<IChartTooltipProps> = ({ rows, overlays, checkLabel, active, label, coordinate }) => {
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
  const fraction = plot && plot.width > NARROW_PLOT_PX && plot.width > cardWidth * 3 ? FLIP_FRACTION : FLIP_FRACTION_NARROW
  const onLeft = plot !== undefined && coordinate !== undefined && coordinate.x > plot.x + plot.width * fraction
  const card = buildTooltipCard(row, overlays, checkLabel)

  return (
    <div ref={anchorRef} className={styles.anchor}>
      <div className={`${styles.card} ${onLeft ? styles.left : styles.right}`}>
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
