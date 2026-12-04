import { useEffect, useMemo, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { CandleChart } from './CandleChart'
import { ChartToolbar, type ChartMode } from './ChartToolbar'
import { ForecastPanel } from './ForecastPanel'
import { PriceChart } from './PriceChart'
import { PriceHeader } from './PriceHeader'
import { RangeBar } from './RangeBar'
import { StatsRow } from './StatsRow'
import {
  buildCandleRows,
  buildLineRows,
  priceRange,
  visibleRange,
  type CheckForecast,
  type CursorReading
} from './chartData'
import { backtest, forecastFrom, forecastPrices, horizonForWindow } from './forecast'
import { dayKey, formatDayShort, formatTime } from './format'
import { useBitcoinCandles } from './useBitcoinCandles'
import { useBitcoinData } from './useBitcoinData'
import { useBitcoinTicker } from './useBitcoinTicker'
import { useChartViewport } from './useChartViewport'
import styles from './BitcoinPage.module.css'

const LEGACY_HISTORY_KEY = 'bitcoin-forecast-history-v1'
const DEFAULT_WINDOW_DAYS = 90

export default function BitcoinPage() {
  const { points, loading, refreshing, error, updatedAt, refresh } = useBitcoinData()
  const ticker = useBitcoinTicker()
  const [mode, setMode] = useState<ChartMode>('line')
  const [cursor, setCursor] = useState<CursorReading | null>(null)
  const [checkEnabled, setCheckEnabled] = useState(false)
  const { candles, loading: candlesLoading, error: candlesError } = useBitcoinCandles(mode === 'candles')

  const dataLength = mode === 'candles' && candles.length > 0 ? candles.length : points.length
  const view = useChartViewport(dataLength, DEFAULT_WINDOW_DAYS)
  const { windowDays, offset: safeOffset } = view
  const horizon = horizonForWindow(windowDays)

  useEffect(() => {
    // Историю снимков прогнозов больше не ведём — убираем старый ключ
    try {
      localStorage.removeItem(LEGACY_HISTORY_KEY)
    } catch {
      // localStorage недоступен — удалять нечего
    }
  }, [])

  useEffect(() => {
    setCursor(null)
  }, [mode, windowDays, safeOffset])

  const forecast = useMemo(() => forecastPrices(points, horizon), [points, horizon])
  const result = useMemo(() => backtest(points, horizon), [points, horizon])

  const check = useMemo<CheckForecast | null>(() => {
    const baseIndex = points.length - 1 - horizon
    if (baseIndex < 0) return null
    const checkPoints = forecastFrom(points, baseIndex, horizon)
    return checkPoints.length > 0 ? { base: points[baseIndex], points: checkPoints } : null
  }, [points, horizon])

  const lineRows = useMemo(
    () => buildLineRows(points, windowDays, forecast, checkEnabled ? check : null, safeOffset),
    [points, windowDays, forecast, checkEnabled, check, safeOffset]
  )
  const candleRows = useMemo(() => buildCandleRows(candles, windowDays, safeOffset), [candles, windowDays, safeOffset])

  const rangeDays = useMemo(
    () => (mode === 'candles' && candles.length > 0 ? candles : points).map(item => dayKey(item.timestamp)),
    [mode, candles, points]
  )
  const range = visibleRange(rangeDays, windowDays, safeOffset)

  const range30 = useMemo(() => priceRange(points, 30), [points])

  const handleModeChange = (next: ChartMode) => {
    setMode(next)
    view.reset()
  }

  const handleRefresh = () => {
    refresh()
    ticker.refresh()
  }

  const last = points[points.length - 1]
  const previous = points[points.length - 2]

  if (loading && !last) {
    return (
      <div className={styles.page}>
        <div className={styles.state}>
          <div className="loading-spinner" />
          <p className={styles.stateText}>Загружаем курс биткоина…</p>
        </div>
      </div>
    )
  }

  if (!last) {
    return (
      <div className={styles.page}>
        <div className={styles.state}>
          <h1 className={styles.stateTitle}>Курс недоступен</h1>
          <p className={styles.stateText}>{error ?? 'Не удалось получить данные.'}</p>
          <button type="button" className={styles.retry} onClick={handleRefresh}>
            <RefreshCw size={16} />
            Повторить
          </button>
        </div>
      </div>
    )
  }

  const hasTicker = ticker.price !== null && ticker.change24h !== null && !ticker.error
  const current = hasTicker ? (ticker.price ?? last.price) : last.price
  const dayChange = previous && previous.price > 0 ? (last.price - previous.price) / previous.price : 0
  const change24h = hasTicker ? (ticker.change24h ?? 0) : dayChange
  const changeLabel = hasTicker ? 'за 24 часа' : 'с начала суток (UTC)'
  const lastUpdate = Math.max(ticker.updatedAt ?? 0, updatedAt ?? 0)
  const forecastEnd = forecast[forecast.length - 1] ?? null
  const checkDate = check ? formatDayShort(dayKey(check.base.timestamp)) : null

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Биткоин</h1>
        <div className={styles.refreshGroup}>
          {lastUpdate > 0 && <span className={styles.updated}>обновлено {formatTime(lastUpdate)}</span>}
          <button
            type="button"
            className={styles.refresh}
            onClick={handleRefresh}
            disabled={refreshing || ticker.loading}
            aria-label="Обновить курс"
          >
            <RefreshCw size={18} className={refreshing || ticker.loading ? styles.spinning : undefined} />
          </button>
        </div>
      </header>

      {error && <div className={styles.error} role="alert">{error}</div>}

      <section className={styles.hero} aria-label="Текущий курс">
        <PriceHeader price={current} change={change24h} changeLabel={changeLabel} reading={cursor} />
        {range30 && (
          <RangeBar low={Math.min(range30.low, current)} high={Math.max(range30.high, current)} current={current} />
        )}
      </section>

      <div className={styles.layout}>
        <section className={styles.chartCard} aria-label="График курса">
          <ChartToolbar
            windowDays={windowDays}
            dataLength={dataLength}
            mode={mode}
            range={range}
            canEarlier={view.canEarlier}
            canLater={view.canLater}
            showReset={safeOffset > 0}
            onWindowChange={view.setWindow}
            onModeChange={handleModeChange}
            onEarlier={view.earlier}
            onLater={view.later}
            onReset={view.reset}
          />

          <div
            ref={view.chartRef}
            className={`${styles.chart} ${view.dragging ? styles.chartDragging : ''}`}
            {...view.pointerProps}
          >
            {mode === 'candles' ? (
              <CandleChart rows={candleRows} loading={candlesLoading} error={candlesError} onCursor={setCursor} />
            ) : (
              <PriceChart
                rows={lineRows}
                showForecast={safeOffset === 0}
                checkLabel={checkEnabled && safeOffset === 0 ? checkDate : null}
                lastDay={safeOffset === 0 ? dayKey(last.timestamp) : null}
                onCursor={setCursor}
              />
            )}
          </div>
        </section>

        <ForecastPanel
          horizonDays={horizon}
          basePrice={last.price}
          end={forecastEnd}
          result={result}
          checkEnabled={checkEnabled}
          checkDate={checkDate}
          onToggleCheck={() => setCheckEnabled(value => !value)}
        />
      </div>

      <StatsRow points={points} />
    </div>
  )
}
