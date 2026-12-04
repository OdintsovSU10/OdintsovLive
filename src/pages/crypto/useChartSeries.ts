import { useMemo } from 'react'
import type { ICoin } from './coins'
import type { IVolumePoint, PricePoint } from './forecast'
import type { Interval } from './intervals'
import { useCoinCandles, type Candle } from './useCoinCandles'

/** График свечей показывает последние 400 дневных свечей; весь запрошенный ряд (1000) нужен только аналогам */
const CHART_CANDLES = 400
const NO_CANDLES: Candle[] = []

/** Ряды, по которым строится график: цена, объём и свечи одного интервала */
export interface IChartSeries {
  points: PricePoint[]
  volumes: IVolumePoint[]
  candles: Candle[]
}

interface IDailyHistory {
  points: PricePoint[]
  volumes: IVolumePoint[]
}

/**
 * Данные графика для выбранного интервала. Дневные — CoinGecko (линия, объём) и дневные свечи Binance.
 * Внутридневные (1ч, 5м) — только свечи Binance: линия по close, объём — из свечей; запрашиваются после
 * того, как дневные свечи прошли проверку пары. Если их нет, интервал принудительно 1д (в хранилище не пишется).
 */
export const useChartSeries = (coin: ICoin, history: IDailyHistory, wanted: Interval) => {
  const lastPrice = history.points[history.points.length - 1]?.price ?? null
  const daily = useCoinCandles(coin, lastPrice, '1d')

  const intradayBlocked = daily.status === 'unavailable' || daily.status === 'error'
  const interval: Interval = intradayBlocked ? '1d' : wanted
  const intraday = useCoinCandles(coin, null, interval !== '1d' && daily.status === 'ready' ? interval : null)

  const series = useMemo<IChartSeries>(() => {
    if (interval === '1d') {
      return { points: history.points, volumes: history.volumes, candles: daily.candles.slice(-CHART_CANDLES) }
    }

    const candles = intraday.status === 'ready' ? intraday.candles : NO_CANDLES
    return {
      points: candles.map(({ timestamp, close }) => ({ timestamp, price: close })),
      volumes: candles.map(({ timestamp, volume }) => ({ timestamp, value: volume ?? 0 })),
      candles
    }
  }, [interval, history.points, history.volumes, daily.candles, intraday.status, intraday.candles])

  const intradayStatus = ((): 'loading' | 'ready' | 'error' | null => {
    if (interval === '1d') return null
    if (intraday.status === 'ready') return 'ready'
    return intraday.status === 'loading' || daily.status === 'loading' ? 'loading' : 'error'
  })()

  return {
    interval,
    intradayBlocked,
    /** Все дневные свечи (до 1000): для аналогов и вкладок */
    dailyCandles: daily.candles,
    dailyStatus: daily.status,
    series,
    intradayStatus,
    refreshIntraday: intraday.refresh
  }
}
