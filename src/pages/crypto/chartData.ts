import { sma } from './analytics'
import { ANALOG_COUNT, priceFromLog, type IAnalogForecast } from './analogs'
import type { ForecastPoint, IVolumePoint, PricePoint } from './forecast'
import { INTERVAL_CONFIG, WINDOW_OPTIONS, keyToMs, rowKey, type Interval } from './intervals'
import type { Candle } from './useCoinCandles'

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

/** Ширина окна (свечей) кнопки периода, которой соответствует окно; null — ширина между кнопками */
export const periodForWindow = (windowBars: number, dataLength: number, interval: Interval): number | null => {
  const match = WINDOW_OPTIONS[interval].find(
    ({ bars }) => bars === windowBars || (bars >= dataLength && windowBars === dataLength)
  )
  return match ? match.bars : null
}

const windowBounds = (length: number, windowBars: number, offsetBars: number) => {
  const end = Math.max(0, length - offsetBars)
  const start = Math.max(0, end - windowBars)
  return { start, end }
}

/** Значения по свечам, не входящие в сам ряд цен: SMA (по ценам серии) и объём (дневной — CoinGecko, внутридневной — Binance) */
export interface IDayLookups {
  sma50: Map<string, number>
  sma200: Map<string, number>
  volume: Map<string, number>
}

export const buildDayLookups = (points: PricePoint[], volumes: IVolumePoint[], interval: Interval): IDayLookups => {
  const toMap = (series: (number | null)[]) => {
    const map = new Map<string, number>()
    series.forEach((value, index) => {
      if (value !== null) map.set(rowKey(points[index].timestamp, interval), value)
    })
    return map
  }

  const volume = new Map<string, number>()
  for (const item of volumes) volume.set(rowKey(item.timestamp, interval), item.value)

  return { sma50: toMap(sma(points, 50)), sma200: toMap(sma(points, 200)), volume }
}

const applyLookups = (row: IOverlayFields & { day: string }, lookups: IDayLookups) => {
  row.sma50 = lookups.sma50.get(row.day)
  row.sma200 = lookups.sma200.get(row.day)
}

/** Аналоги: от цены стыка, свечи — стык + h (история аналогов может отличаться от ряда графика) */
const addAnalogs = <R extends IForecastFields & { day: string }>(
  rows: Map<string, R>,
  makeRow: (day: string) => R,
  seam: { day: string; price: number },
  analog: IAnalogForecast,
  interval: Interval
) => {
  const seamRow: IForecastFields | undefined = rows.get(seam.day)
  if (!seamRow) return

  const seamMs = keyToMs(seam.day)
  seamRow.analog = seam.price
  analog.logPaths.forEach((_, index) => {
    seamRow[analogPathKey(index)] = seam.price
  })

  for (let step = 1; step <= analog.horizon; step += 1) {
    const day = rowKey(seamMs + step * INTERVAL_CONFIG[interval].stepMs, interval)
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
  analog: IAnalogForecast | null,
  interval: Interval
) => {
  const seamRow = rows.get(seam.day)
  if (!seamRow) return

  seamRow.median = seam.price
  seamRow.band50 = [seam.price, seam.price]
  seamRow.band90 = [seam.price, seam.price]

  for (const point of forecast) {
    const day = rowKey(point.timestamp, interval)
    if (day <= seam.day) continue

    const row = rows.get(day) ?? makeRow(day)
    rows.set(day, row)
    row.median = point.median
    row.band50 = [point.lower50, point.upper50]
    row.band90 = [point.lower90, point.upper90]
  }

  if (analog) addAnalogs(rows, makeRow, seam, analog, interval)

  if (!check) return

  const baseRow = rows.get(rowKey(check.base.timestamp, interval))
  if (baseRow) {
    baseRow.checkMedian = check.base.price
    baseRow.checkBand = [check.base.price, check.base.price]
  }
  for (const point of check.points) {
    const row = rows.get(rowKey(point.timestamp, interval))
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
  windowBars: number,
  forecast: ForecastPoint[],
  check: CheckForecast | null,
  analog: IAnalogForecast | null,
  offsetBars: number,
  lookups: IDayLookups,
  interval: Interval
): ChartRow[] => {
  const { start, end } = windowBounds(points.length, windowBars, offsetBars)
  const rows = new Map<string, ChartRow>()

  for (let i = start; i < end; i += 1) {
    const day = rowKey(points[i].timestamp, interval)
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
  if (offsetBars === 0 && last) {
    const seam = { day: rowKey(last.timestamp, interval), price: last.price }
    addForecast(rows, day => ({ day }), seam, forecast, check, analog, interval)
  }

  return sortedRows(rows)
}

/** Ряды для свечей: те же веер и прошлый прогноз, что на линии; стык — close последней свечи */
export const buildCandleRows = (
  candles: Candle[],
  windowBars: number,
  offsetBars: number,
  forecast: ForecastPoint[],
  check: CheckForecast | null,
  analog: IAnalogForecast | null,
  lookups: IDayLookups,
  interval: Interval
): CandleRow[] => {
  const { start, end } = windowBounds(candles.length, windowBars, offsetBars)
  const rows = new Map<string, CandleRow>()

  for (let i = start; i < end; i += 1) {
    const candle = candles[i]
    const day = rowKey(candle.timestamp, interval)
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
  if (offsetBars === 0 && last) {
    const seam = { day: rowKey(last.timestamp, interval), price: last.close }
    addForecast(rows, day => ({ day }), seam, forecast, check, analog, interval)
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

/** Видимый диапазон окна: ключи первой и последней строки окна */
export const visibleRange = (keys: string[], windowBars: number, offsetBars: number): [string, string] | null => {
  if (keys.length === 0) return null

  const { start, end } = windowBounds(keys.length, windowBars, offsetBars)
  const from = keys[start]
  const to = keys[Math.max(start, end - 1)]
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
