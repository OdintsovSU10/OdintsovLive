import { useMemo } from 'react'
import {
  buildCandleRows,
  buildDayLookups,
  buildLineRows,
  type CandleRow,
  type ChartRow,
  type CheckForecast
} from './chartData'
import { forecastFrom, forecastPrices, type ForecastPoint, type IVolumePoint, type PricePoint } from './forecast'
import type { Candle } from './useCoinCandles'

interface IChartModel {
  forecast: ForecastPoint[]
  check: CheckForecast | null
  lineRows: ChartRow[]
  candleRows: CandleRow[]
}

/** Прогноз, прошлый прогноз и ряды обоих графиков на общем окне (ширина и смещение) */
export const useChartModel = (
  points: PricePoint[],
  volumes: IVolumePoint[],
  candles: Candle[],
  windowDays: number,
  offset: number,
  horizon: number,
  checkEnabled: boolean
): IChartModel => {
  const forecast = useMemo(() => forecastPrices(points, horizon), [points, horizon])

  const check = useMemo<CheckForecast | null>(() => {
    const baseIndex = points.length - 1 - horizon
    if (baseIndex < 0) return null
    const checkPoints = forecastFrom(points, baseIndex, horizon)
    return checkPoints.length > 0 ? { base: points[baseIndex], points: checkPoints } : null
  }, [points, horizon])

  const lookups = useMemo(() => buildDayLookups(points, volumes), [points, volumes])
  const shownCheck = checkEnabled ? check : null

  const lineRows = useMemo(
    () => buildLineRows(points, windowDays, forecast, shownCheck, offset, lookups),
    [points, windowDays, forecast, shownCheck, offset, lookups]
  )
  const candleRows = useMemo(
    () => buildCandleRows(candles, windowDays, offset, forecast, shownCheck, lookups),
    [candles, windowDays, offset, forecast, shownCheck, lookups]
  )

  return { forecast, check, lineRows, candleRows }
}
