import { useEffect, useMemo, useState } from 'react'
import { ChartCard } from './ChartCard'
import type { ChartMode } from './ChartToolbar'
import { CoinPicker } from './CoinPicker'
import { CoinStrip } from './CoinStrip'
import { InfoTabs } from './InfoTabs'
import { MetricsGrid } from './MetricsGrid'
import { OverlaysSheet } from './OverlaysSheet'
import { PriceHeader } from './PriceHeader'
import { RangeBar } from './RangeBar'
import { RefreshControl } from './RefreshControl'
import { BottomSheet } from '../../components/ui/BottomSheet'
import { computeAnalytics } from './analytics'
import { priceRange, visibleRange } from './chartData'
import type { ICoin } from './coins'
import { buildHorizonRows, horizonForWindow } from './forecast'
import { dayKey, formatDayShort } from './format'
import { removeKey } from './storage'
import { useAnalogs } from './useAnalogs'
import { useChartModel } from './useChartModel'
import { useChartViewport } from './useChartViewport'
import { useCoinCandles } from './useCoinCandles'
import { useCoinHistory } from './useCoinHistory'
import { useCoinSelection } from './useCoinSelection'
import { useCoinTickers } from './useCoinTickers'
import { useMediaQuery } from './useMediaQuery'
import { useOverlays } from './useOverlays'
import styles from './CryptoPage.module.css'

const DEFAULT_WINDOW_DAYS = 90
/** График свечей показывает последние 400 дневных свечей; весь запрошенный ряд (1000) нужен только аналогам */
const CHART_CANDLES = 400
/** Ключи прежней версии страницы (только биткоин) — больше не нужны */
const LEGACY_KEYS = ['bitcoin-forecast-history-v1', 'bitcoin-price-history-v1', 'bitcoin-candles-v2', 'bitcoin-ticker-v1']

export default function CryptoPage() {
  const isPhone = useMediaQuery('(max-width: 767px)')
  const { coin, favorites, selectCoin, toggleFavorite, canAddFavorite } = useCoinSelection()
  const history = useCoinHistory(coin.id)
  const { points, volumes } = history
  const last = points[points.length - 1]
  const previous = points[points.length - 2]

  const tickerIds = useMemo(() => [...new Set([...favorites.map(item => item.id), coin.id])], [favorites, coin.id])
  const ticker = useCoinTickers(tickerIds)
  const { candles: allCandles, status: candlesStatus } = useCoinCandles(coin, last?.price ?? null)
  const candles = useMemo(() => allCandles.slice(-CHART_CANDLES), [allCandles])

  const [requestedMode, setRequestedMode] = useState<ChartMode>('line')
  const [checkEnabled, setCheckEnabled] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [overlaysOpen, setOverlaysOpen] = useState(false)
  const { overlays, toggle: toggleOverlay } = useOverlays()

  const candlesUnavailable = candlesStatus === 'unavailable'
  const mode: ChartMode = requestedMode === 'candles' && !candlesUnavailable ? 'candles' : 'line'
  const dataLength = mode === 'candles' && candles.length > 0 ? candles.length : points.length
  const view = useChartViewport(dataLength, DEFAULT_WINDOW_DAYS)
  const { windowDays, offset, reset: resetView } = view
  const horizon = horizonForWindow(windowDays)

  useEffect(() => {
    LEGACY_KEYS.forEach(removeKey)
  }, [])

  // Другая монета: курсор и смещение сбрасываются, ширина окна остаётся
  useEffect(() => {
    resetView()
  }, [coin.id])

  const analogRows = useAnalogs(points, allCandles)
  const analog = overlays.analogs ? (analogRows.find(row => row.horizon === horizon)?.forecast ?? null) : null
  const { check, lineRows, candleRows } = useChartModel(
    points,
    volumes,
    candles,
    windowDays,
    offset,
    horizon,
    checkEnabled,
    analog
  )
  const horizonRows = useMemo(() => buildHorizonRows(points), [points])
  const analytics = useMemo(() => computeAnalytics(points, volumes), [points, volumes])
  const range30 = useMemo(() => priceRange(points, 30), [points])
  const rangeDays = useMemo(
    () => (mode === 'candles' && candles.length > 0 ? candles : points).map(item => dayKey(item.timestamp)),
    [mode, candles, points]
  )

  const quote = ticker.tickers[coin.id]
  const current = quote?.usd ?? last?.price ?? null
  const dayChange = last && previous ? last.price / previous.price - 1 : null
  const change24h = quote ? quote.change24h : dayChange
  const lastUpdate = Math.max(ticker.updatedAt ?? 0, history.updatedAt ?? 0) || null
  const lastCandle = candles[candles.length - 1]
  const lastDay = last ? dayKey(mode === 'candles' && lastCandle ? lastCandle.timestamp : last.timestamp) : ''
  const checkDate = check ? formatDayShort(dayKey(check.base.timestamp)) : null
  const status = last ? 'ready' : history.loading ? 'loading' : 'error'

  const stripCoins = favorites.some(item => item.id === coin.id) ? favorites : [...favorites, coin]
  const busy = history.refreshing || ticker.loading

  const handleRefresh = () => {
    history.refresh()
    ticker.refresh()
  }

  const handleModeChange = (next: ChartMode) => {
    setRequestedMode(next)
    resetView()
  }

  const handlePick = (next: ICoin) => {
    selectCoin(next)
    setPickerOpen(false)
  }

  const refreshControl = <RefreshControl updatedAt={lastUpdate} busy={busy} onRefresh={handleRefresh} iconOnly={isPhone} />

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div className={styles.titleGroup}>
          <h1 className={styles.title}>Крипта</h1>
          {!isPhone && refreshControl}
        </div>
        <div className={styles.strip}>
          <CoinStrip
            coins={stripCoins}
            selectedId={coin.id}
            tickers={ticker.tickers}
            onSelect={selectCoin}
            onAdd={() => setPickerOpen(true)}
          />
        </div>
      </header>

      {history.error && last && <div className={styles.error} role="alert">{history.error}</div>}

      <section className={styles.hero} aria-label="Ключевые показатели">
        <div className={styles.priceRow}>
          <div className={styles.priceMain}>
            <PriceHeader
              price={current}
              change={change24h}
              changeLabel={quote ? 'за 24 часа' : 'с начала суток (UTC)'}
            />
          </div>
          {!isPhone && range30 && current !== null && (
            <div className={styles.rangeBox}>
              <RangeBar low={Math.min(range30.low, current)} high={Math.max(range30.high, current)} current={current} />
            </div>
          )}
          {isPhone && refreshControl}
        </div>
        {!isPhone && last && <MetricsGrid points={points} analytics={analytics} />}
      </section>

      <div className={styles.layout}>
        <ChartCard
          view={view}
          compact={isPhone}
          status={status}
          errorText={history.error ?? 'Не удалось получить данные.'}
          mode={mode}
          candlesAvailable={!candlesUnavailable}
          dataLength={dataLength}
          range={visibleRange(rangeDays, windowDays, offset)}
          overlays={overlays}
          lineRows={lineRows}
          candleRows={candleRows}
          candlesLoading={candlesStatus === 'loading'}
          candlesError={candlesStatus === 'error' ? 'Не удалось загрузить свечи.' : null}
          checkDate={checkDate}
          checkEnabled={checkEnabled}
          lastDay={lastDay}
          onModeChange={handleModeChange}
          onToggleOverlay={toggleOverlay}
          onOpenOverlays={() => setOverlaysOpen(true)}
          onRetry={history.refresh}
        />
        <InfoTabs
          withMetrics={isPhone}
          points={points}
          analytics={analytics}
          horizonRows={horizonRows}
          analogRows={analogRows}
          horizon={horizon}
          basePrice={last?.price ?? 0}
          checkDate={checkDate}
          checkEnabled={checkEnabled}
          onToggleCheck={() => setCheckEnabled(value => !value)}
        />
      </div>

      {pickerOpen && (
        <BottomSheet title="Монеты" onClose={() => setPickerOpen(false)}>
          <CoinPicker
            favorites={favorites}
            canAddFavorite={canAddFavorite}
            onSelect={handlePick}
            onToggleFavorite={toggleFavorite}
          />
        </BottomSheet>
      )}
      {overlaysOpen && <OverlaysSheet overlays={overlays} onToggle={toggleOverlay} onClose={() => setOverlaysOpen(false)} />}
    </div>
  )
}
