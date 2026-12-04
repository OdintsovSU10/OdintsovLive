import type { PricePoint } from './forecast'

/** Длина образца и окна-кандидата, дни (доходностей) */
export const ANALOG_SAMPLE_DAYS = 30
/** Сколько аналогов берём */
export const ANALOG_COUNT = 7
/** Выбранные аналоги отстоят друг от друга не меньше чем на столько дней */
export const ANALOG_MIN_GAP_DAYS = 10
export const ANALOG_BACKTEST_DAYS = 180

const MIN_STD = 1e-9

/** Ряд цен с готовыми z-нормированными путями всех окон: считается один раз и делится между горизонтами */
export interface IAnalogSeries {
  points: PricePoint[]
  logPrices: Float64Array
  /** Для каждого дня t (t ≥ L): L значений нормированного кумулятивного лог-пути окна (t−L, t] */
  paths: Float64Array
  valid: Uint8Array
}

export interface IAnalogForecast {
  horizon: number
  /** ln(P[t+h]/P[t]) медианы по аналогам, h = 1..horizon */
  logMedian: number[]
  /** То же для каждого из аналогов (по возрастанию расстояния) */
  logPaths: number[][]
  /** Начало каждого аналога (день t−L, от которого считается путь), мс */
  starts: number[]
}

export interface IAnalogBacktest {
  /** Дней, для которых нашлось K аналогов */
  samples: number
  /** Средняя |ошибка| прогноза по аналогам, доля от факта */
  mapeAnalog: number
  /** Средняя |ошибка| прогноза «без изменений» на тех же днях */
  mapeNaive: number
  /** Доля дней, где направление изменения угадано */
  hitRate: number
}

export interface IAnalogRow {
  horizon: number
  forecast: IAnalogForecast | null
  check: IAnalogBacktest | null
}

const L = ANALOG_SAMPLE_DAYS

export const prepareAnalogSeries = (points: PricePoint[]): IAnalogSeries => {
  const length = points.length
  const logPrices = new Float64Array(length)
  for (let i = 0; i < length; i += 1) logPrices[i] = Math.log(points[i].price)

  const paths = new Float64Array(length * L)
  const valid = new Uint8Array(length)

  for (let t = L; t < length; t += 1) {
    const offset = t * L
    const base = logPrices[t - L]
    let mean = 0
    for (let k = 1; k <= L; k += 1) {
      const value = logPrices[t - L + k] - base
      paths[offset + k - 1] = value
      mean += value
    }
    mean /= L

    let variance = 0
    for (let k = 0; k < L; k += 1) {
      const centered = paths[offset + k] - mean
      paths[offset + k] = centered
      variance += centered * centered
    }
    const std = Math.sqrt(variance / L)
    if (!(std > MIN_STD)) continue

    for (let k = 0; k < L; k += 1) paths[offset + k] /= std
    valid[t] = 1
  }

  return { points, logPrices, paths, valid }
}

const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/**
 * Аналоги по данным до endIndex включительно: K ближайших (z-нормированный кумулятивный лог-путь за 30 дней)
 * окон, будущее которых на horizon дней уже известно. null — не набралось K аналогов с разносом ≥ 10 дней.
 */
export const findAnalogs = (
  series: IAnalogSeries,
  endIndex: number,
  horizon: number,
  count = ANALOG_COUNT
): IAnalogForecast | null => {
  const { points, logPrices, paths, valid } = series
  const last = Math.min(endIndex, points.length - 1)
  const maxT = last - horizon
  if (!valid[last] || maxT < L) return null

  const size = maxT - L + 1
  const distances = new Float64Array(size)
  const sample = last * L

  for (let t = L; t <= maxT; t += 1) {
    if (!valid[t]) {
      distances[t - L] = Number.POSITIVE_INFINITY
      continue
    }
    const offset = t * L
    let sum = 0
    for (let k = 0; k < L; k += 1) {
      const diff = paths[offset + k] - paths[sample + k]
      sum += diff * diff
    }
    distances[t - L] = sum
  }

  const picked: number[] = []
  while (picked.length < count) {
    let best = -1
    let bestDistance = Number.POSITIVE_INFINITY
    for (let i = 0; i < size; i += 1) {
      if (distances[i] < bestDistance) {
        bestDistance = distances[i]
        best = i
      }
    }
    if (best < 0) return null

    picked.push(best + L)
    const from = Math.max(0, best - ANALOG_MIN_GAP_DAYS + 1)
    const to = Math.min(size - 1, best + ANALOG_MIN_GAP_DAYS - 1)
    for (let i = from; i <= to; i += 1) distances[i] = Number.POSITIVE_INFINITY
  }

  const logPathsList = picked.map(t => {
    const path: number[] = []
    for (let h = 1; h <= horizon; h += 1) path.push(logPrices[t + h] - logPrices[t])
    return path
  })
  const logMedian = Array.from({ length: horizon }, (_, index) => median(logPathsList.map(path => path[index])))

  return {
    horizon,
    logMedian,
    logPaths: logPathsList,
    starts: picked.map(t => points[t - L].timestamp)
  }
}

/** Цена по лог-приращению от базы */
export const priceFromLog = (base: number, logChange: number): number => base * Math.exp(logChange)

/** Проверка на истории: прогноз по аналогам на horizon дней от каждого дня окна против факта, рядом — «без изменений» */
export const backtestAnalogs = (
  series: IAnalogSeries,
  horizon: number,
  windowDays = ANALOG_BACKTEST_DAYS
): IAnalogBacktest | null => {
  const { points } = series
  const lastIndex = points.length - 1
  const from = Math.max(L + horizon, lastIndex - horizon - windowDays)

  let samples = 0
  let errorAnalog = 0
  let errorNaive = 0
  let hits = 0

  for (let t = from; t <= lastIndex - horizon; t += 1) {
    const found = findAnalogs(series, t, horizon)
    if (!found) continue

    const base = points[t].price
    const actual = points[t + horizon].price
    const predicted = priceFromLog(base, found.logMedian[horizon - 1])

    samples += 1
    errorAnalog += Math.abs(predicted - actual) / actual
    errorNaive += Math.abs(base - actual) / actual
    if (Math.sign(predicted - base) === Math.sign(actual - base)) hits += 1
  }

  if (samples === 0) return null
  return { samples, mapeAnalog: errorAnalog / samples, mapeNaive: errorNaive / samples, hitRate: hits / samples }
}

/** Аналоги и их проверка по каждому горизонту таблиц; нормированные окна считаются один раз */
export const buildAnalogRows = (points: PricePoint[], horizons: readonly number[]): IAnalogRow[] => {
  const series = prepareAnalogSeries(points)
  const lastIndex = points.length - 1
  return horizons.map(horizon => ({
    horizon,
    forecast: findAnalogs(series, lastIndex, horizon),
    check: backtestAnalogs(series, horizon)
  }))
}
