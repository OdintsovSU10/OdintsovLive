import { dayKey } from './format'
import type { PricePoint } from './forecast'
import type { Candle } from './useBitcoinCandles'

const DAYS_IN_YEAR = 365
const YEAR_WINDOW = 365
const RETURNS_WINDOW = 90
const VOLUME_AVG_DAYS = 30

export interface IDayReturn {
  /** Доля: 0,05 = +5% */
  change: number
  day: string
}

export interface IReturnStats {
  upShare: number
  best: IDayReturn
  worst: IDayReturn
}

export interface IVolumeStats {
  /** Объём последней (неполной, UTC) свечи, $ */
  last: number
  /** Средний дневной объём за 30 свечей до последней, $ */
  average30: number
  /** last / average30 */
  ratio: number
}

export interface IAnalytics {
  vol30: number | null
  vol90: number | null
  /** Расстояние цены до SMA, доля */
  distanceSma50: number | null
  distanceSma200: number | null
  /** Просадка от максимума за 365 дней (≤ 0) */
  drawdownFromHigh: number | null
  /** Максимальная просадка за 365 дней (≤ 0) */
  maxDrawdown: number | null
  returns: IReturnStats | null
  volume: IVolumeStats | null
}

const std = (values: number[]): number => {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1))
}

/** Годовая волатильность: σ дневных лог-доходностей за последние days дней × √365 */
export const realizedVol = (points: PricePoint[], days: number): number | null => {
  if (points.length < days + 1) return null

  const tail = points.slice(-(days + 1))
  const returns: number[] = []
  for (let i = 1; i < tail.length; i += 1) returns.push(Math.log(tail[i].price / tail[i - 1].price))

  const sigma = std(returns)
  return Number.isFinite(sigma) ? sigma * Math.sqrt(DAYS_IN_YEAR) : null
}

/** Скользящая средняя по n точкам; для первых n-1 точек — null */
export const sma = (points: PricePoint[], n: number): (number | null)[] => {
  const result: (number | null)[] = []
  let sum = 0

  for (let i = 0; i < points.length; i += 1) {
    sum += points[i].price
    if (i >= n) sum -= points[i - n].price
    result.push(i >= n - 1 ? sum / n : null)
  }

  return result
}

/** Расстояние последней цены до последнего значения SMA, доля */
const distanceToSma = (points: PricePoint[], n: number): number | null => {
  const last = points[points.length - 1]
  const average = sma(points, n)[points.length - 1]
  return last && average ? last.price / average - 1 : null
}

interface IDrawdown {
  current: number
  max: number
}

/** Просадки за последние YEAR_WINDOW точек: текущая — от максимума, максимальная — от пика к последующему минимуму */
const drawdowns = (points: PricePoint[]): IDrawdown | null => {
  const tail = points.slice(-YEAR_WINDOW)
  if (tail.length < 2) return null

  let peak = tail[0].price
  let max = 0
  for (const point of tail) {
    peak = Math.max(peak, point.price)
    max = Math.min(max, point.price / peak - 1)
  }

  return { current: tail[tail.length - 1].price / peak - 1, max }
}

const returnStats = (points: PricePoint[]): IReturnStats | null => {
  const tail = points.slice(-(RETURNS_WINDOW + 1))
  if (tail.length < 2) return null

  const returns: IDayReturn[] = []
  for (let i = 1; i < tail.length; i += 1) {
    returns.push({ change: tail[i].price / tail[i - 1].price - 1, day: dayKey(tail[i].timestamp) })
  }

  const up = returns.filter(item => item.change > 0).length
  const best = returns.reduce((acc, item) => (item.change > acc.change ? item : acc))
  const worst = returns.reduce((acc, item) => (item.change < acc.change ? item : acc))
  return { upShare: up / returns.length, best, worst }
}

const volumeStats = (candles: Candle[]): IVolumeStats | null => {
  const last = candles[candles.length - 1]
  const previous = candles.slice(-(VOLUME_AVG_DAYS + 1), -1)
  if (!last || previous.length === 0) return null

  const average30 = previous.reduce((sum, candle) => sum + candle.quoteVolume, 0) / previous.length
  return average30 > 0 ? { last: last.quoteVolume, average30, ratio: last.quoteVolume / average30 } : null
}

export const computeAnalytics = (points: PricePoint[], candles: Candle[]): IAnalytics => {
  const drawdown = drawdowns(points)

  return {
    vol30: realizedVol(points, 30),
    vol90: realizedVol(points, 90),
    distanceSma50: distanceToSma(points, 50),
    distanceSma200: distanceToSma(points, 200),
    drawdownFromHigh: drawdown?.current ?? null,
    maxDrawdown: drawdown?.max ?? null,
    returns: returnStats(points),
    volume: volumeStats(candles)
  }
}
