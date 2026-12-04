import { useMemo } from 'react'
import { buildAnalogRows, type IAnalogRow } from './analogs'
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
