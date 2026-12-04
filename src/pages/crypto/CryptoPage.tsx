import { useEffect, useMemo, useState } from 'react'
import { ChartCard } from './ChartCard'
import type { ChartMode } from './ChartToolbar'
import { CoinPicker } from './CoinPicker'
import { CoinStrip } from './CoinStrip'
import { InfoTabs } from './InfoTabs'
import { MetricsGrid } from './MetricsGrid'
import { PriceHeader } from './PriceHeader'
import { RangeBar } from './RangeBar'
import { RefreshControl } from './RefreshControl'
import { BottomSheet } from '../../components/ui/BottomSheet'
import { computeAnalytics } from './analytics'
import { priceRange } from './chartData'
import type { ICoin } from './coins'
import { buildHorizonRows } from './forecast'
import { formatDayShort, formatKeyDateTime } from './format'
import { INTERVAL_CONFIG, rowKey } from './intervals'
import { removeKey } from './storage'
import { useAnalogs } from './useAnalogs'
import { useChartModel } from './useChartModel'
import { useChartViewport } from './useChartViewport'
import { useChartSeries } from './useChartSeries'
import { useCoinHistory } from './useCoinHistory'
import { useCoinSelection } from './useCoinSelection'
import { useCoinTickers } from './useCoinTickers'
import { useMediaQuery } from './useMediaQuery'
import { useOverlays } from './useOverlays'
import styles from './CryptoPage.module.css'

/** Ключи прежней версии страницы (только биткоин) — больше не нужны */
const LEGACY_KEYS = ['bitcoin-forecast-history-v1', 'bitcoin-price-history-v1', 'bitcoin-candles-v2', 'bitcoin-ticker-v1']

export default function CryptoPage() {
  const isPhone = useMediaQuery('(max-width: 767px)')
  // Компактный вид: телефон или невысокий планшет/ноутбук (1024×768) — метрики во вкладке, тулбар в одну строку
  const isCompact = useMediaQuery('(max-width: 767px), (max-width: 1199px) and (max-height: 900px)')
  const { coin, favorites, selectCoin, toggleFavorite, canAddFavorite } = useCoinSelection()
  const history = useCoinHistory(coin.id)
  const { points } = history
  const last = points[points.length - 1]
  const previous = points[points.length - 2]

  const tickerIds = useMemo(() => [...new Set([...favorites.map(item => item.id), coin.id])], [favorites, coin.id])
  const ticker = useCoinTickers(tickerIds)
  const { overlays, interval: wantedInterval, toggle: toggleOverlay, selectInterval } = useOverlays()
  const chart = useChartSeries(coin, history, wantedInterval)
  const { interval, series, intradayStatus, dailyCandles, dailyStatus } = chart

  const [requestedMode, setRequestedMode] = useState<ChartMode>('line')
  const [checkEnabled, setCheckEnabled] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [overlaysOpen, setOverlaysOpen] = useState(false)

  const candlesUnavailable = dailyStatus === 'unavailable'
  const mode: ChartMode = requestedMode === 'candles' && !candlesUnavailable ? 'candles' : 'line'
  const dataLength = mode === 'candles' && series.candles.length > 0 ? series.candles.length : series.points.length
  const config = INTERVAL_CONFIG[interval]
  const view = useChartViewport(dataLength, config.defaultWindow, config.minWindow)
  const { windowBars, offset, reset: resetView, setWindow } = view

  useEffect(() => {
    LEGACY_KEYS.forEach(removeKey)
  }, [])

  // Другая монета: курсор и смещение сбрасываются, ширина окна остаётся
  useEffect(() => {
    resetView()
  }, [coin.id])

  // Другой интервал — окно по умолчанию для него (в том числе когда 1ч/5м для монеты недоступны и интервал вернулся к 1д)
  useEffect(() => {
    setWindow(INTERVAL_CONFIG[interval].defaultWindow)
  }, [interval])

  const analogRows = useAnalogs(points, dailyCandles)
  const { horizon, check, lineRows, candleRows, range, lastKey } = useChartModel({
    interval,
    mode,
    series,
    windowBars,
    offset,
    checkEnabled,
    analogsOn: overlays.analogs,
    dailyAnalogs: analogRows
  })
  const horizonRows = useMemo(() => buildHorizonRows(points), [points])
  const analytics = useMemo(() => computeAnalytics(points, history.volumes), [points, history.volumes])
  const range30 = useMemo(() => priceRange(points, 30), [points])

  const quote = ticker.tickers[coin.id]
  const current = quote?.usd ?? last?.price ?? null
  const dayChange = last && previous ? last.price / previous.price - 1 : null
  const change24h = quote ? quote.change24h : dayChange
  const lastUpdate = Math.max(ticker.updatedAt ?? 0, history.updatedAt ?? 0) || null
  const checkKey = check ? rowKey(check.base.timestamp, interval) : null
  const checkDate = checkKey ? (interval === '1d' ? formatDayShort(checkKey) : formatKeyDateTime(checkKey)) : null
  const historyStatus = last ? 'ready' : history.loading ? 'loading' : 'error'
  // Пока нет истории CoinGecko, свечи не сверить с ценой: ошибку и «Повторить» берём из истории, а не крутим спиннер
  const intradayShown = last ? intradayStatus : null
  const status = intradayShown ?? historyStatus
  const errorText = intradayShown ? 'Не удалось загрузить свечи.' : (history.error ?? 'Не удалось получить данные.')

  const stripCoins = favorites.some(item => item.id === coin.id) ? favorites : [...favorites, coin]
  const busy = history.refreshing || ticker.loading

  const handleRefresh = () => {
    history.refresh()
    ticker.refresh()
    chart.refreshIntraday()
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
          {!isCompact && range30 && current !== null && (
            <div className={styles.rangeBox}>
              <RangeBar low={Math.min(range30.low, current)} high={Math.max(range30.high, current)} current={current} />
            </div>
          )}
          {isPhone && refreshControl}
        </div>
        {!isCompact && last && <MetricsGrid points={points} analytics={analytics} />}
      </section>

      <div className={styles.layout}>
        <ChartCard
          view={view}
          compact={isCompact}
          coinId={coin.id}
          interval={interval}
          intradayBlocked={chart.intradayBlocked}
          status={status}
          errorText={errorText}
          mode={mode}
          candlesAvailable={!candlesUnavailable}
          dataLength={dataLength}
          range={range}
          overlays={overlays}
          lineRows={lineRows}
          candleRows={candleRows}
          candlesLoading={dailyStatus === 'loading'}
          candlesError={dailyStatus === 'error' ? 'Не удалось загрузить свечи.' : null}
          checkDate={checkDate}
          checkEnabled={checkEnabled}
          lastDay={lastKey}
          overlaysOpen={overlaysOpen}
          onModeChange={handleModeChange}
          onIntervalChange={selectInterval}
          onToggleOverlay={toggleOverlay}
          onOpenOverlays={() => setOverlaysOpen(true)}
          onCloseOverlays={() => setOverlaysOpen(false)}
          onRetry={intradayShown ? chart.refreshIntraday : history.refresh}
        />
        <InfoTabs
          withMetrics={isCompact}
          interval={interval}
          points={points}
          analytics={analytics}
          horizonRows={horizonRows}
          analogRows={analogRows}
          horizon={interval === '1d' ? horizon : 0}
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
    </div>
  )
}
