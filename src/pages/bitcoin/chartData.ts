import type { MouseHandlerDataParam } from 'recharts'
import { dayKey } from './format'
import type { ForecastPoint, Period, PricePoint } from './forecast'
import type { Candle } from './useBitcoinCandles'

export const PERIOD_DAYS: Record<Period, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  '365d': 365
}

export interface ChartRow {
  day: string
  price?: number
  median?: number
  band50?: [number, number]
  band90?: [number, number]
  checkMedian?: number
  checkBand?: [number, number]
}

export interface CandleRow {
  day: string
  open: number
  high: number
  low: number
  close: number
  range: [number, number]
}

/** Показания под курсором — отображаются в PriceHeader */
export type CursorReading =
  | { kind: 'price'; day: string; price: number }
  | { kind: 'forecast'; day: string; median: number; lower90: number; upper90: number }
  | { kind: 'candle'; day: string; open: number; high: number; low: number; close: number }

export interface CheckForecast {
  base: PricePoint
  points: ForecastPoint[]
}

/** Кнопка периода, которой соответствует ширина окна; 'custom' — ширина между кнопками */
export const periodForWindow = (windowDays: number, dataLength: number): Period | 'custom' => {
  const entries = Object.entries(PERIOD_DAYS) as [Period, number][]
  const match = entries.find(([, days]) => days === windowDays || (days >= dataLength && windowDays === dataLength))
  return match ? match[0] : 'custom'
}

const windowBounds = (length: number, windowDays: number, offsetDays: number) => {
  const end = Math.max(0, length - offsetDays)
  const start = Math.max(0, end - windowDays)
  return { start, end }
}

/** Ряды для линейного графика: факт, веер прогноза и (по желанию) прошлый прогноз */
export const buildLineRows = (
  points: PricePoint[],
  windowDays: number,
  forecast: ForecastPoint[],
  check: CheckForecast | null,
  offsetDays: number
): ChartRow[] => {
  const { start, end } = windowBounds(points.length, windowDays, offsetDays)
  const rows = new Map<string, ChartRow>()

  const getRow = (timestamp: number): ChartRow => {
    const day = dayKey(timestamp)
    const existing = rows.get(day)
    if (existing) return existing

    const row: ChartRow = { day }
    rows.set(day, row)
    return row
  }

  const visible = points.slice(start, end)
  for (const point of visible) getRow(point.timestamp).price = point.price

  const last = visible[visible.length - 1]
  if (offsetDays === 0 && last) {
    const seam = getRow(last.timestamp)
    seam.median = last.price
    seam.band50 = [last.price, last.price]
    seam.band90 = [last.price, last.price]

    for (const point of forecast) {
      const row = getRow(point.timestamp)
      row.median = point.median
      row.band50 = [point.lower50, point.upper50]
      row.band90 = [point.lower90, point.upper90]
    }

    if (check) {
      const baseRow = rows.get(dayKey(check.base.timestamp))
      if (baseRow) {
        baseRow.checkMedian = check.base.price
        baseRow.checkBand = [check.base.price, check.base.price]
      }
      for (const point of check.points) {
        const row = rows.get(dayKey(point.timestamp))
        if (!row) continue
        row.checkMedian = point.median
        row.checkBand = [point.lower90, point.upper90]
      }
    }
  }

  return [...rows.values()].sort((a, b) => a.day.localeCompare(b.day))
}

export const buildCandleRows = (candles: Candle[], windowDays: number, offsetDays: number): CandleRow[] => {
  const { start, end } = windowBounds(candles.length, windowDays, offsetDays)

  return candles.slice(start, end).map(candle => ({
    day: dayKey(candle.timestamp),
    open: candle.open,
    high: candle.high,
    low: candle.low,
    close: candle.close,
    range: [candle.low, candle.high]
  }))
}

/** Домен оси Y для свечей: от минимума low до максимума high с полями */
export const candleDomain = (rows: CandleRow[]): [number, number] => {
  if (rows.length === 0) return [0, 1]

  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  for (const row of rows) {
    if (row.low < min) min = row.low
    if (row.high > max) max = row.high
  }

  const padding = (max - min) * 0.06 || max * 0.01
  return [min - padding, max + padding]
}

export const readingFromRow = (row: ChartRow): CursorReading | null => {
  if (row.price !== undefined) return { kind: 'price', day: row.day, price: row.price }
  if (row.median !== undefined && row.band90) {
    return { kind: 'forecast', day: row.day, median: row.median, lower90: row.band90[0], upper90: row.band90[1] }
  }
  return null
}

export const readingFromCandle = (row: CandleRow): CursorReading => ({
  kind: 'candle',
  day: row.day,
  open: row.open,
  high: row.high,
  low: row.low,
  close: row.close
})

/** Индекс строки под курсором из события recharts v3 (null — курсор ушёл) */
export const getActiveIndex = (state: MouseHandlerDataParam): number | null => {
  const raw = state.activeTooltipIndex ?? state.activeIndex
  if (raw === null || raw === undefined) return null

  const index = Number(raw)
  return Number.isInteger(index) && index >= 0 ? index : null
}

/** Подпись видимого диапазона: список дат окна → «4 дек. — 3 мар.» (ключи дней) */
export const visibleRange = (days: string[], windowDays: number, offsetDays: number): [string, string] | null => {
  if (days.length === 0) return null

  const { start, end } = windowBounds(days.length, windowDays, offsetDays)
  const from = days[start]
  const to = days[Math.max(start, end - 1)]
  return from && to ? [from, to] : null
}

/** Изменение цены за N дней относительно последней точки (доля) */
export const changeOverDays = (points: PricePoint[], days: number): number => {
  const current = points[points.length - 1]
  const base = points[Math.max(0, points.length - 1 - days)]
  return current && base && base.price > 0 ? (current.price - base.price) / base.price : 0
}

/** Минимум и максимум цены за последние N точек */
export const priceRange = (points: PricePoint[], days: number): { low: number; high: number } | null => {
  const prices = points.slice(-days).map(point => point.price)
  return prices.length > 0 ? { low: Math.min(...prices), high: Math.max(...prices) } : null
}
