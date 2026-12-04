import type { FC } from 'react'
import { pointToPixel, readRuler, type IChartGeometry, type IPixel, type IRulerSpan } from './ruler'
import type { Interval } from './intervals'
import styles from './RulerOverlay.module.css'

interface IRulerOverlayProps {
  geometry: IChartGeometry | null
  span: IRulerSpan | null
  interval: Interval
  /** Режим двух касаний: до первого касания показываем подсказку */
  mode: boolean
}

/** Длина и ширина наконечника стрелки, px */
const HEAD_LENGTH = 9
const HEAD_ANGLE = Math.PI / 7
/** Плашка не выходит за область графика: рядом с краем уезжает на другую сторону точки */
const PLAQUE_WIDTH = 150
const PLAQUE_HEIGHT = 44
const PLAQUE_GAP = 8

const arrowHead = (from: IPixel, to: IPixel): string => {
  const angle = Math.atan2(to.y - from.y, to.x - from.x)
  const side = (delta: number): IPixel => ({
    x: to.x - HEAD_LENGTH * Math.cos(angle + delta),
    y: to.y - HEAD_LENGTH * Math.sin(angle + delta)
  })
  const [left, right] = [side(HEAD_ANGLE), side(-HEAD_ANGLE)]
  return `M${left.x},${left.y} L${to.x},${to.y} L${right.x},${right.y}`
}

/** Слой линейки поверх графика: прямоугольник, стрелка и плашка с изменением цены и временем; события не ловит */
export const RulerOverlay: FC<IRulerOverlayProps> = ({ geometry, span, interval, mode }) => {
  if (!geometry) return null

  const start = span ? pointToPixel(geometry, span.start) : null
  const end = span?.end ? pointToPixel(geometry, span.end) : null
  const reading = span ? readRuler(geometry, span, interval) : null
  const { plot } = geometry

  if (!span || !start) {
    return mode ? (
      <div className={styles.overlay}>
        <div className={styles.hint}>Линейка: укажите начало</div>
      </div>
    ) : null
  }

  const tone = !reading || reading.rising ? styles.up : styles.down
  const left = end ? Math.min(start.x, end.x) : start.x
  const top = end ? Math.min(start.y, end.y) : start.y

  const plaqueRight = end ? end.x + PLAQUE_GAP + PLAQUE_WIDTH > plot.x + plot.width : false
  const plaqueBelow = end ? end.y - PLAQUE_GAP - PLAQUE_HEIGHT < plot.y : false

  return (
    <div className={`${styles.overlay} ${tone}`} aria-hidden="true">
      <svg className={styles.svg}>
        <defs>
          <clipPath id="ruler-plot-clip">
            <rect x={plot.x} y={plot.y} width={plot.width} height={plot.height} />
          </clipPath>
        </defs>
        <g clipPath="url(#ruler-plot-clip)">
          {end && (
            <>
              <rect
                className={styles.box}
                x={left}
                y={top}
                width={Math.abs(end.x - start.x)}
                height={Math.abs(end.y - start.y)}
              />
              <line className={styles.arrow} x1={start.x} y1={start.y} x2={end.x} y2={end.y} />
              <path className={styles.arrow} d={arrowHead(start, end)} />
            </>
          )}
          <circle className={styles.dot} cx={start.x} cy={start.y} r={3.5} />
        </g>
      </svg>
      {mode && !end && <div className={styles.hint}>Укажите конец</div>}
      {end && reading && (
        <div
          className={`${styles.plaque} ${plaqueRight ? styles.plaqueLeft : ''} ${plaqueBelow ? styles.plaqueBelow : ''}`}
          style={{ left: end.x, top: end.y }}
        >
          <div className={styles.change}>{reading.change}</div>
          <div className={styles.span}>{reading.span}</div>
        </div>
      )}
    </div>
  )
}
