import { useMemo } from 'react'
import { buildAnalogRows, findAnalogs, prepareAnalogSeries, type IAnalogForecast, type IAnalogRow } from './analogs'
import { FORECAST_HORIZONS, type PricePoint } from './forecast'
import type { Candle } from './useCoinCandles'

/**
 * Аналоги по каждому горизонту таблиц. История — закрытия свечей Binance (до 1000 дней),
 * без свечей — дневной ряд CoinGecko (365 дней).
 */
export const useAnalogs = (points: PricePoint[], candles: Candle[]): IAnalogRow[] =>
  useMemo(() => {
    const history = candles.length > 0 ? candles.map(({ timestamp, close }) => ({ timestamp, price: close })) : points
    return history.length > 0 ? buildAnalogRows(history, FORECAST_HORIZONS) : []
  }, [points, candles])

/** Аналоги для внутридневного графика: ряд — закрытия свечей интервала, один горизонт, без проверки на истории */
export const useIntradayAnalog = (points: PricePoint[], horizon: number, enabled: boolean): IAnalogForecast | null =>
  useMemo(() => {
    if (!enabled || points.length === 0) return null
    return findAnalogs(prepareAnalogSeries(points), points.length - 1, horizon)
  }, [points, horizon, enabled])
