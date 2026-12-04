export interface PricePoint {
  timestamp: number
  price: number
}

/** Объём торгов за сутки, $ */
export interface IVolumePoint {
  timestamp: number
  value: number
}

export interface ForecastPoint {
  timestamp: number
  median: number
  lower50: number
  upper50: number
  lower90: number
  upper90: number
}

export interface BacktestResult {
  samples: number
  /** Среднее |изменение цены за горизонт| / факт — типичное отклонение от текущей */
  meanMove: number
  /** Доля фактов внутри полосы 90% */
  coverage90: number
  /** Доля фактов внутри полосы 50% */
  coverage50: number
}

/** Горизонт прогноза (дней) от ширины окна графика */
export const horizonForWindow = (windowDays: number): number => {
  if (windowDays <= 7) return 7
  if (windowDays <= 30) return 14
  if (windowDays <= 90) return 30
  return 60
}

export const VOL_LOOKBACK_DAYS = 90
/** Нижняя граница волатильности — за год: на истории полоса по 90 дням оказалась узкой */
export const VOL_FLOOR_DAYS = 365
/** Тренд — средний дневной рост за год ×0,5: из проверенных вариантов наименьшая ошибка */
export const DRIFT_LOOKBACK_DAYS = 365
export const DRIFT_SHRINK = 0.5
export const BACKTEST_WINDOW_DAYS = 180

const MIN_RETURNS = 20
const BACKTEST_MIN_INDEX = 91
export const DAY_MS = 24 * 60 * 60 * 1000
const Z_50 = 0.674
const Z_90 = 1.645

const sampleStd = (values: number[]): number => {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1))
}

/** Настройки модели: шаг свечи, окна σ и учёт тренда; дневные значения — по умолчанию */
export interface IForecastModel {
  stepMs: number
  /** Последние N доходностей для σ */
  volLookback: number
  /** Нижняя граница σ — по последним N доходностям (Infinity — по всей серии) */
  volFloor: number
  /** Тренд = эта доля среднего роста за год; 0 — тренда нет */
  driftShrink: number
}

export const DAILY_MODEL: IForecastModel = {
  stepMs: DAY_MS,
  volLookback: VOL_LOOKBACK_DAYS,
  volFloor: VOL_FLOOR_DAYS,
  driftShrink: DRIFT_SHRINK
}

/** Внутридневные свечи: σ по 90 последним доходностям, но не ниже σ всей серии; тренд не берём */
export const intradayModel = (stepMs: number): IForecastModel => ({
  stepMs,
  volLookback: VOL_LOOKBACK_DAYS,
  volFloor: Number.POSITIVE_INFINITY,
  driftShrink: 0
})

interface ModelParams {
  /** Дневной тренд лог-доходности */
  mu: number
  /** Дневная волатильность: max(за 90 дней, за год) */
  sigma: number
}

/** Параметры модели по points[0..endIndex] */
const estimateParams = (points: PricePoint[], endIndex: number, model: IForecastModel): ModelParams | null => {
  const end = Math.min(endIndex, points.length - 1)
  const returns: number[] = []
  for (let i = 1; i <= end; i += 1) {
    returns.push(Math.log(points[i].price / points[i - 1].price))
  }

  if (returns.length < MIN_RETURNS) return null

  const sigma = Math.max(sampleStd(returns.slice(-model.volLookback)), sampleStd(returns.slice(-model.volFloor)))
  if (!Number.isFinite(sigma) || sigma <= 0) return null

  const drift = returns.slice(-DRIFT_LOOKBACK_DAYS)
  const mu = (model.driftShrink * drift.reduce((sum, value) => sum + value, 0)) / drift.length
  return { mu, sigma }
}

/** Прогноз по данным points[0..endIndex]: лог-блуждание с трендом, полосы растут как √h */
export const forecastFrom = (
  points: PricePoint[],
  endIndex: number,
  horizonDays: number,
  model: IForecastModel = DAILY_MODEL
): ForecastPoint[] => {
  const params = estimateParams(points, endIndex, model)
  if (!params) return []
  const { mu, sigma } = params

  const base = points[Math.min(endIndex, points.length - 1)]

  return Array.from({ length: horizonDays }, (_, index) => {
    const step = index + 1
    const center = mu * step
    const spread = sigma * Math.sqrt(step)

    return {
      timestamp: base.timestamp + step * model.stepMs,
      median: base.price * Math.exp(center),
      lower50: base.price * Math.exp(center - Z_50 * spread),
      upper50: base.price * Math.exp(center + Z_50 * spread),
      lower90: base.price * Math.exp(center - Z_90 * spread),
      upper90: base.price * Math.exp(center + Z_90 * spread)
    }
  })
}

export const forecastPrices = (
  points: PricePoint[],
  horizonDays: number,
  model: IForecastModel = DAILY_MODEL
): ForecastPoint[] => forecastFrom(points, points.length - 1, horizonDays, model)

/** Проверка модели на истории: прогноз на horizonDays от каждого дня окна против факта */
export const backtest = (
  points: PricePoint[],
  horizonDays: number,
  windowDays = BACKTEST_WINDOW_DAYS
): BacktestResult | null => {
  const last = points.length - 1
  const from = Math.max(BACKTEST_MIN_INDEX, last - horizonDays - windowDays)
  const to = last - horizonDays

  let samples = 0
  let moveSum = 0
  let in90 = 0
  let in50 = 0

  for (let t = from; t <= to; t += 1) {
    const target = forecastFrom(points, t, horizonDays)[horizonDays - 1]
    if (!target) continue

    const actual = points[t + horizonDays].price
    samples += 1
    moveSum += Math.abs(points[t].price - actual) / actual
    if (actual >= target.lower90 && actual <= target.upper90) in90 += 1
    if (actual >= target.lower50 && actual <= target.upper50) in50 += 1
  }

  if (samples === 0) return null

  return {
    samples,
    meanMove: moveSum / samples,
    coverage90: in90 / samples,
    coverage50: in50 / samples
  }
}

/** Горизонты таблиц прогноза и проверки (совпадают со значениями horizonForWindow) */
export const FORECAST_HORIZONS = [7, 14, 30, 60] as const

export interface IHorizonRow {
  horizon: number
  /** Прогноз на последний день горизонта; null — истории не хватает */
  end: ForecastPoint | null
  result: BacktestResult | null
}

/** Прогноз и проверка модели по каждому горизонту; параметры модели от горизонта не зависят — прогноз считается один раз */
export const buildHorizonRows = (points: PricePoint[]): IHorizonRow[] => {
  const longest = forecastPrices(points, FORECAST_HORIZONS[FORECAST_HORIZONS.length - 1])
  return FORECAST_HORIZONS.map(horizon => ({
    horizon,
    end: longest[horizon - 1] ?? null,
    result: backtest(points, horizon)
  }))
}
