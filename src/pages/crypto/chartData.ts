import { sma } from './analytics'
import { ANALOG_COUNT, priceFromLog, type IAnalogForecast } from './analogs'
import { dayKey } from './format'
import { DAY_MS, type ForecastPoint, type IVolumePoint, type Period, type PricePoint } from './forecast'
import type { Candle } from './useCoinCandles'

export const PERIOD_DAYS: Record<Period, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  '365d': 365
}

/** Ключ поля строки с путём k-го аналога */
export const analogPathKey = (index: number): `path${number}` => `path${index}`

interface IForecastFields {
  /** Медиана аналогов, цена */
  analog?: number
  /** Изменение медианы аналогов к цене стыка (доля) */
  analogDelta?: number
  median?: number
  band50?: [number, number]
  band90?: [number, number]
  checkMedian?: number
  checkBand?: [number, number]
  /** Пути отдельных аналогов: path0 … path6 */
  [key: `path${number}`]: number | undefined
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

/** Значения по дням, не входящие в сам ряд цен: SMA (по дневным ценам) и объём (CoinGecko) */
export interface IDayLookups {
  sma50: Map<string, number>
  sma200: Map<string, number>
  volume: Map<string, number>
}

export const buildDayLookups = (points: PricePoint[], volumes: IVolumePoint[]): IDayLookups => {
  const toMap = (series: (number | null)[]) => {
    const map = new Map<string, number>()
    series.forEach((value, index) => {
      if (value !== null) map.set(dayKey(points[index].timestamp), value)
    })
    return map
  }

  const volume = new Map<string, number>()
  for (const item of volumes) volume.set(dayKey(item.timestamp), item.value)

  return { sma50: toMap(sma(points, 50)), sma200: toMap(sma(points, 200)), volume }
}

const applyLookups = (row: IOverlayFields & { day: string }, lookups: IDayLookups) => {
  row.sma50 = lookups.sma50.get(row.day)
  row.sma200 = lookups.sma200.get(row.day)
}

/** Аналоги: от цены стыка, дни — стык + h (история аналогов может отличаться от ряда графика) */
const addAnalogs = <R extends IForecastFields & { day: string }>(
  rows: Map<string, R>,
  makeRow: (day: string) => R,
  seam: { day: string; price: number },
  analog: IAnalogForecast
) => {
  const seamRow: IForecastFields | undefined = rows.get(seam.day)
  if (!seamRow) return

  const seamMs = Date.parse(`${seam.day}T00:00:00Z`)
  seamRow.analog = seam.price
  analog.logPaths.forEach((_, index) => {
    seamRow[analogPathKey(index)] = seam.price
  })

  for (let step = 1; step <= analog.horizon; step += 1) {
    const day = dayKey(seamMs + step * DAY_MS)
    const existing = rows.get(day) ?? makeRow(day)
    rows.set(day, existing)
    const row: IForecastFields = existing
    row.analog = priceFromLog(seam.price, analog.logMedian[step - 1])
    row.analogDelta = row.analog / seam.price - 1
    analog.logPaths.forEach((path, index) => {
      row[analogPathKey(index)] = priceFromLog(seam.price, path[step - 1])
    })
  }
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
  check: CheckForecast | null,
  analog: IAnalogForecast | null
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

  if (analog) addAnalogs(rows, makeRow, seam, analog)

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
  analog: IAnalogForecast | null,
  offsetDays: number,
  lookups: IDayLookups
): ChartRow[] => {
  const { start, end } = windowBounds(points.length, windowDays, offsetDays)
  const rows = new Map<string, ChartRow>()

  for (let i = start; i < end; i += 1) {
    const day = dayKey(points[i].timestamp)
    const prev = points[i - 1]?.price
    const row: ChartRow = {
      day,
      price: points[i].price,
      prev,
      volume: lookups.volume.get(day),
      up: prev === undefined || points[i].price >= prev
    }
    applyLookups(row, lookups)
    rows.set(day, row)
  }

  const last = points[end - 1]
  if (offsetDays === 0 && last) {
    addForecast(rows, day => ({ day }), { day: dayKey(last.timestamp), price: last.price }, forecast, check, analog)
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
  analog: IAnalogForecast | null,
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
      volume: lookups.volume.get(day),
      up: candle.close >= candle.open
    }
    applyLookups(row, lookups)
    rows.set(day, row)
  }

  const last = candles[end - 1]
  if (offsetDays === 0 && last) {
    addForecast(rows, day => ({ day }), { day: dayKey(last.timestamp), price: last.close }, forecast, check, analog)
  }

  return sortedRows(rows)
}

export interface IOverlayFlags {
  sma50: boolean
  sma200: boolean
  log: boolean
  /** Прогноз «по аналогам» */
  analogs: boolean
}

/** Домен оси Y для свечей: low/high, полосы прогноза, аналоги и включённые SMA, с полями (на лог-шкале — в долях) */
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
    if (flags.analogs) {
      include(row.analog)
      for (let index = 0; index < ANALOG_COUNT; index += 1) include(row[analogPathKey(index)])
    }
  }

  if (!Number.isFinite(min) || !Number.isFinite(max) || min <= 0) return [0, 1]

  if (flags.log) {
    const factor = Math.pow(max / min, 0.06) || 1.01
    return [min / factor, max * factor]
  }

  const padding = (max - min) * 0.06 || max * 0.01
  return [min - padding, max + padding]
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
