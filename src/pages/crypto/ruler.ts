import { formatPercent, formatPlain, formatSpan } from './format'
import type { Interval } from './intervals'

/** Что линейка знает о графике: область построения (px относительно блока графика), ключи по оси X, домен оси Y */
export interface IChartGeometry {
  plot: { x: number; y: number; width: number; height: number }
  /** Ключи строк в порядке оси X — полосы равной ширины */
  keys: string[]
  yDomain: [number, number]
  log: boolean
}

/** Точка измерения привязана к данным: ключ свечи и цена; пиксели считаются при показе */
export interface IRulerPoint {
  key: string
  price: number
}

export interface IRulerSpan {
  start: IRulerPoint
  end: IRulerPoint | null
}

export interface IPixel {
  x: number
  y: number
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

const toScale = (value: number, log: boolean) => (log ? Math.log(value) : value)

const fromScale = (value: number, log: boolean) => (log ? Math.exp(value) : value)

export const sameGeometry = (a: IChartGeometry | null, b: IChartGeometry | null): boolean => {
  if (a === b) return true
  if (!a || !b) return false

  return (
    a.log === b.log
    && a.plot.x === b.plot.x
    && a.plot.y === b.plot.y
    && a.plot.width === b.plot.width
    && a.plot.height === b.plot.height
    && a.yDomain[0] === b.yDomain[0]
    && a.yDomain[1] === b.yDomain[1]
    && a.keys.length === b.keys.length
    && a.keys.every((key, index) => key === b.keys[index])
  )
}

/** Пиксель графика → ключ свечи и цена (за пределами области построения — на ближайшем краю) */
export const pixelToPoint = (geometry: IChartGeometry, pixel: IPixel): IRulerPoint | null => {
  const { plot, keys, yDomain, log } = geometry
  if (keys.length === 0 || plot.width <= 0 || plot.height <= 0) return null

  const index = clamp(Math.floor(((pixel.x - plot.x) / plot.width) * keys.length), 0, keys.length - 1)
  const fraction = clamp((pixel.y - plot.y) / plot.height, 0, 1)
  const [low, high] = [toScale(yDomain[0], log), toScale(yDomain[1], log)]
  return { key: keys[index], price: fromScale(high - fraction * (high - low), log) }
}

/** Ключ свечи и цена → пиксель графика; null — свечи уже нет в окне */
export const pointToPixel = (geometry: IChartGeometry, point: IRulerPoint): IPixel | null => {
  const { plot, keys, yDomain, log } = geometry
  const index = keys.indexOf(point.key)
  if (index < 0 || plot.width <= 0 || plot.height <= 0) return null

  const [low, high] = [toScale(yDomain[0], log), toScale(yDomain[1], log)]
  const fraction = high > low ? (toScale(point.price, log) - low) / (high - low) : 0.5
  return {
    x: plot.x + ((index + 0.5) * plot.width) / keys.length,
    y: plot.y + (1 - clamp(fraction, 0, 1)) * plot.height
  }
}

export interface IRulerReading {
  /** Подпись цены: «+1 234 $ (+2,45%)» */
  change: string
  /** Подпись времени: «18 свечей · 18 ч» */
  span: string
  rising: boolean
}

/** Показания линейки: изменение цены от начала к концу и протяжённость по времени */
export const readRuler = (geometry: IChartGeometry, span: IRulerSpan, interval: Interval): IRulerReading | null => {
  if (!span.end) return null

  const from = geometry.keys.indexOf(span.start.key)
  const to = geometry.keys.indexOf(span.end.key)
  if (from < 0 || to < 0) return null

  const diff = span.end.price - span.start.price
  const sign = diff > 0 ? '+' : diff < 0 ? '−' : ''
  const share = span.start.price > 0 ? diff / span.start.price : 0
  return {
    change: `${sign}${formatPlain(Math.abs(diff))} $ (${formatPercent(share, 2).replace('-', '−')})`,
    span: formatSpan(Math.abs(to - from), interval),
    rising: diff >= 0
  }
}
