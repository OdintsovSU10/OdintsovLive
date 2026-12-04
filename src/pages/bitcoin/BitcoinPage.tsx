import { useEffect, useMemo, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { BacktestTable } from './BacktestTable'
import { ChartCard } from './ChartCard'
import type { ChartMode } from './ChartToolbar'
import { CheckToggle } from './CheckToggle'
import { ForecastTable } from './ForecastTable'
import { MetricsGrid } from './MetricsGrid'
import { PriceHeader } from './PriceHeader'
import { RangeBar } from './RangeBar'
import { ReturnsTable } from './ReturnsTable'
import { computeAnalytics } from './analytics'
import { priceRange, visibleRange, type CursorReading } from './chartData'
import { buildHorizonRows, horizonForWindow } from './forecast'
import { dayKey, formatDayShort, formatTime } from './format'
import { useBitcoinCandles } from './useBitcoinCandles'
import { useBitcoinData } from './useBitcoinData'
import { useBitcoinTicker } from './useBitcoinTicker'
import { useChartModel } from './useChartModel'
import { useChartViewport } from './useChartViewport'
import { useOverlays } from './useOverlays'
import styles from './BitcoinPage.module.css'

const LEGACY_HISTORY_KEY = 'bitcoin-forecast-history-v1'
const DEFAULT_WINDOW_DAYS = 90

export default function BitcoinPage() {
  const { points, loading, refreshing, error, updatedAt, refresh } = useBitcoinData()
  const ticker = useBitcoinTicker()
  const [mode, setMode] = useState<ChartMode>('line')
  const [cursor, setCursor] = useState<CursorReading | null>(null)
  const [checkEnabled, setCheckEnabled] = useState(false)
  const { overlays, toggle: toggleOverlay } = useOverlays()
  const { candles, loading: candlesLoading, error: candlesError } = useBitcoinCandles()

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

  const { check, lineRows, candleRows } = useChartModel(points, candles, windowDays, safeOffset, horizon, checkEnabled)
  const horizonRows = useMemo(() => buildHorizonRows(points), [points])
  const analytics = useMemo(() => computeAnalytics(points, candles), [points, candles])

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
  const lastCandle = candles[candles.length - 1]
  const lastDay = dayKey(mode === 'candles' && lastCandle ? lastCandle.timestamp : last.timestamp)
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

      <section className={styles.hero} aria-label="Ключевые показатели">
        <div className={styles.priceColumn}>
          <PriceHeader
            price={current}
            change={change24h}
            changeLabel={changeLabel}
            reading={cursor}
            showSma50={overlays.sma50}
          />
          {range30 && (
            <RangeBar low={Math.min(range30.low, current)} high={Math.max(range30.high, current)} current={current} />
          )}
        </div>
        <MetricsGrid points={points} analytics={analytics} />
      </section>

      <div className={styles.layout}>
        <ChartCard
          view={view}
          mode={mode}
          dataLength={dataLength}
          range={range}
          overlays={overlays}
          lineRows={lineRows}
          candleRows={candleRows}
          candlesLoading={candlesLoading}
          candlesError={candlesError}
          checkDate={checkDate}
          checkEnabled={checkEnabled}
          lastDay={lastDay}
          onModeChange={handleModeChange}
          onToggleOverlay={toggleOverlay}
          onCursor={setCursor}
        />

        <aside className={styles.side} aria-label="Прогноз и статистика">
          <ForecastTable rows={horizonRows} basePrice={last.price} activeHorizon={horizon} />
          <BacktestTable rows={horizonRows} activeHorizon={horizon} />
          {checkDate && (
            <CheckToggle enabled={checkEnabled} date={checkDate} onToggle={() => setCheckEnabled(value => !value)} />
          )}
          <ReturnsTable analytics={analytics} />
          <p className={styles.note}>
            Случайное блуждание с трендом: тренд — половина годового, разброс по волатильности за 90 дней, но не ниже
            годовой. Объём — Binance BTCUSDT, сутки по UTC. Не инвестиционная рекомендация.
          </p>
        </aside>
      </div>
    </div>
  )
}
