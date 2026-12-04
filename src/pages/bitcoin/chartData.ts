import type { MouseHandlerDataParam } from 'recharts'
import { sma } from './analytics'
import { dayKey } from './format'
import type { ForecastPoint, Period, PricePoint } from './forecast'
import type { Candle } from './useBitcoinCandles'

export const PERIOD_DAYS: Record<Period, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  '365d': 365
}

interface IForecastFields {
  median?: number
  band50?: [number, number]
  band90?: [number, number]
  checkMedian?: number
  checkBand?: [number, number]
}

/** Поля, общие для строк линии и свечей: наложения, объём и предыдущее закрытие */
interface IOverlayFields {
  sma50?: number
  sma200?: number
  /** Объём дня, $ (нет у дней прогноза) */
  volume?: number
  /** День закрыт не ниже открытия */
  up?: boolean
  /** Закрытие предыдущего дня — из полного ряда, до нарезки окна */
  prev?: number
}

export interface ChartRow extends IForecastFields, IOverlayFields {
  day: string
  price?: number
}

/** У дней прогноза OHLC нет — форма свечи для них ничего не рисует */
export interface CandleRow extends IForecastFields, IOverlayFields {
  day: string
  open?: number
  high?: number
  low?: number
  close?: number
  range?: [number, number]
}

/** Показания под курсором — отображаются в PriceHeader */
export type CursorReading =
  | { kind: 'price'; day: string; price: number; prev?: number; sma50?: number }
  | { kind: 'forecast'; day: string; median: number; lower50: number; upper50: number; lower90: number; upper90: number }
  | { kind: 'candle'; day: string; open: number; high: number; low: number; close: number; prev?: number; volume?: number }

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

/** Значения по дням, не входящие в сам ряд цен: SMA (по дневным ценам) и объём (по свечам) */
export interface IDayLookups {
  sma50: Map<string, number>
  sma200: Map<string, number>
  volume: Map<string, { value: number; up: boolean }>
}

export const buildDayLookups = (points: PricePoint[], candles: Candle[]): IDayLookups => {
  const toMap = (series: (number | null)[]) => {
    const map = new Map<string, number>()
    series.forEach((value, index) => {
      if (value !== null) map.set(dayKey(points[index].timestamp), value)
    })
    return map
  }

  const volume = new Map<string, { value: number; up: boolean }>()
  for (const candle of candles) {
    volume.set(dayKey(candle.timestamp), { value: candle.quoteVolume, up: candle.close >= candle.open })
  }

  return { sma50: toMap(sma(points, 50)), sma200: toMap(sma(points, 200)), volume }
}

const applyLookups = (row: IOverlayFields & { day: string }, lookups: IDayLookups) => {
  row.sma50 = lookups.sma50.get(row.day)
  row.sma200 = lookups.sma200.get(row.day)
}

/**
 * Веер прогноза поверх уже собранных строк: стык — последний факт, дальше строки будущих дней
 * (только позже seamDay). Прошлый прогноз ложится на существующие строки.
 */
const addForecast = <R extends IForecastFields & { day: string }>(
  rows: Map<string, R>,
  makeRow: (day: string) => R,
  seam: { day: string; price: number },
  forecast: ForecastPoint[],
  check: CheckForecast | null
) => {
  const seamRow = rows.get(seam.day)
  if (!seamRow) return

  seamRow.median = seam.price
  seamRow.band50 = [seam.price, seam.price]
  seamRow.band90 = [seam.price, seam.price]

  for (const point of forecast) {
    const day = dayKey(point.timestamp)
    if (day <= seam.day) continue

    const row = rows.get(day) ?? makeRow(day)
    rows.set(day, row)
    row.median = point.median
    row.band50 = [point.lower50, point.upper50]
    row.band90 = [point.lower90, point.upper90]
  }

  if (!check) return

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

const sortedRows = <R extends { day: string }>(rows: Map<string, R>): R[] =>
  [...rows.values()].sort((a, b) => a.day.localeCompare(b.day))

/** Ряды для линейного графика: факт, веер прогноза и (по желанию) прошлый прогноз */
export const buildLineRows = (
  points: PricePoint[],
  windowDays: number,
  forecast: ForecastPoint[],
  check: CheckForecast | null,
  offsetDays: number,
  lookups: IDayLookups
): ChartRow[] => {
  const { start, end } = windowBounds(points.length, windowDays, offsetDays)
  const rows = new Map<string, ChartRow>()

  for (let i = start; i < end; i += 1) {
    const day = dayKey(points[i].timestamp)
    const volume = lookups.volume.get(day)
    const row: ChartRow = { day, price: points[i].price, prev: points[i - 1]?.price, volume: volume?.value, up: volume?.up }
    applyLookups(row, lookups)
    rows.set(day, row)
  }

  const last = points[end - 1]
  if (offsetDays === 0 && last) {
    addForecast(rows, day => ({ day }), { day: dayKey(last.timestamp), price: last.price }, forecast, check)
  }

  return sortedRows(rows)
}

/** Ряды для свечей: те же веер и прошлый прогноз, что на линии; стык — close последней свечи */
export const buildCandleRows = (
  candles: Candle[],
  windowDays: number,
  offsetDays: number,
  forecast: ForecastPoint[],
  check: CheckForecast | null,
  lookups: IDayLookups
): CandleRow[] => {
  const { start, end } = windowBounds(candles.length, windowDays, offsetDays)
  const rows = new Map<string, CandleRow>()

  for (let i = start; i < end; i += 1) {
    const candle = candles[i]
    const day = dayKey(candle.timestamp)
    const row: CandleRow = {
      day,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
      range: [candle.low, candle.high],
      prev: candles[i - 1]?.close,
      volume: candle.quoteVolume,
      up: candle.close >= candle.open
    }
    applyLookups(row, lookups)
    rows.set(day, row)
  }

  const last = candles[end - 1]
  if (offsetDays === 0 && last) {
    addForecast(rows, day => ({ day }), { day: dayKey(last.timestamp), price: last.close }, forecast, check)
  }

  return sortedRows(rows)
}

export interface IOverlayFlags {
  sma50: boolean
  sma200: boolean
  log: boolean
}

/** Домен оси Y для свечей: low/high, полосы прогноза и включённые SMA, с полями (на лог-шкале — в долях) */
export const candleDomain = (rows: CandleRow[], flags: IOverlayFlags): [number, number] => {
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  const include = (value: number | undefined) => {
    if (value === undefined) return
    if (value < min) min = value
    if (value > max) max = value
  }

  for (const row of rows) {
    include(row.low)
    include(row.high)
    include(row.band90?.[0])
    include(row.band90?.[1])
    include(row.checkBand?.[0])
    include(row.checkBand?.[1])
    if (flags.sma50) include(row.sma50)
    if (flags.sma200) include(row.sma200)
  }

  if (!Number.isFinite(min) || !Number.isFinite(max) || min <= 0) return [0, 1]

  if (flags.log) {
    const factor = Math.pow(max / min, 0.06) || 1.01
    return [min / factor, max * factor]
  }

  const padding = (max - min) * 0.06 || max * 0.01
  return [min - padding, max + padding]
}

const forecastReading = (row: IForecastFields & { day: string }): CursorReading | null =>
  row.median !== undefined && row.band50 && row.band90
    ? {
        kind: 'forecast',
        day: row.day,
        median: row.median,
        lower50: row.band50[0],
        upper50: row.band50[1],
        lower90: row.band90[0],
        upper90: row.band90[1]
      }
    : null

export const readingFromRow = (row: ChartRow): CursorReading | null =>
  row.price !== undefined
    ? { kind: 'price', day: row.day, price: row.price, prev: row.prev, sma50: row.sma50 }
    : forecastReading(row)

export const readingFromCandle = (row: CandleRow): CursorReading | null =>
  row.open !== undefined && row.high !== undefined && row.low !== undefined && row.close !== undefined
    ? {
        kind: 'candle',
        day: row.day,
        open: row.open,
        high: row.high,
        low: row.low,
        close: row.close,
        prev: row.prev,
        volume: row.volume
      }
    : forecastReading(row)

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
