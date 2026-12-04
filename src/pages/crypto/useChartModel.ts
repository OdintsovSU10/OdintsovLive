import { useMemo } from 'react'
import {
  buildCandleRows,
  buildDayLookups,
  buildLineRows,
  visibleRange,
  type CandleRow,
  type ChartRow,
  type CheckForecast
} from './chartData'
import type { IAnalogRow } from './analogs'
import { DAILY_MODEL, forecastFrom, forecastPrices, horizonForWindow, intradayModel, type ForecastPoint } from './forecast'
import { INTERVAL_CONFIG, rowKey, type Interval } from './intervals'
import type { ChartMode } from './ChartToolbar'
import type { IChartSeries } from './useChartSeries'
import { useIntradayAnalog } from './useAnalogs'

interface IChartModelInput {
  interval: Interval
  mode: ChartMode
  series: IChartSeries
  windowBars: number
  offset: number
  checkEnabled: boolean
  analogsOn: boolean
  /** Аналоги дневного ряда по горизонтам таблиц — для интервала 1д */
  dailyAnalogs: IAnalogRow[]
}

interface IChartModel {
  forecast: ForecastPoint[]
  /** Горизонт прогноза на графике, свечей */
  horizon: number
  check: CheckForecast | null
  lineRows: ChartRow[]
  candleRows: CandleRow[]
  /** Первая и последняя строка видимого окна (ключи) */
  range: [string, string] | null
  /** Ключ последней свечи (граница «сегодня/сейчас» и начало прогноза) */
  lastKey: string
}

/**
 * Прогноз, аналоги, прошлый прогноз и ряды обоих графиков на общем окне (ширина и смещение).
 * Дневной интервал — модель с трендом и горизонтом от ширины окна; внутридневные — без тренда, горизонт фиксирован.
 */
export const useChartModel = ({
  interval,
  mode,
  series,
  windowBars,
  offset,
  checkEnabled,
  analogsOn,
  dailyAnalogs
}: IChartModelInput): IChartModel => {
  const { points, volumes, candles } = series
  const daily = interval === '1d'
  const horizon = INTERVAL_CONFIG[interval].horizon ?? horizonForWindow(windowBars)
  const model = useMemo(() => (daily ? DAILY_MODEL : intradayModel(INTERVAL_CONFIG[interval].stepMs)), [daily, interval])

  const forecast = useMemo(() => forecastPrices(points, horizon, model), [points, horizon, model])

  const check = useMemo<CheckForecast | null>(() => {
    const baseIndex = points.length - 1 - horizon
    if (baseIndex < 0) return null
    const checkPoints = forecastFrom(points, baseIndex, horizon, model)
    return checkPoints.length > 0 ? { base: points[baseIndex], points: checkPoints } : null
  }, [points, horizon, model])

  const intradayAnalog = useIntradayAnalog(points, horizon, analogsOn && !daily)
  const analog = analogsOn
    ? daily
      ? (dailyAnalogs.find(row => row.horizon === horizon)?.forecast ?? null)
      : intradayAnalog
    : null

  const lookups = useMemo(() => buildDayLookups(points, volumes, interval), [points, volumes, interval])
  const shownCheck = checkEnabled ? check : null

  const lineRows = useMemo(
    () => buildLineRows(points, windowBars, forecast, shownCheck, analog, offset, lookups, interval),
    [points, windowBars, forecast, shownCheck, analog, offset, lookups, interval]
  )
  const candleRows = useMemo(
    () => buildCandleRows(candles, windowBars, offset, forecast, shownCheck, analog, lookups, interval),
    [candles, windowBars, offset, forecast, shownCheck, analog, lookups, interval]
  )

  const shown = mode === 'candles' && candles.length > 0 ? candles : points
  const keys = useMemo(() => shown.map(item => rowKey(item.timestamp, interval)), [shown, interval])
  const range = useMemo(() => visibleRange(keys, windowBars, offset), [keys, windowBars, offset])

  return { forecast, horizon, check, lineRows, candleRows, range, lastKey: keys[keys.length - 1] ?? '' }
}
