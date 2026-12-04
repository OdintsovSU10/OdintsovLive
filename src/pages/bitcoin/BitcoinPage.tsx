import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  History,
  Info,
  RefreshCw
} from 'lucide-react'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts'
import { SegmentedControl, type SegmentOption } from '../../components/ui/SegmentedControl'
import {
  FORECAST_HORIZON_DAYS,
  FORECAST_LOOKBACK_DAYS,
  forecastPrices,
  type ForecastPoint,
  type PricePoint
} from './forecast'
import { loadForecastHistory, saveForecastSnapshot, type ForecastSnapshot } from './forecastHistory'
import { useBitcoinCandles, type Candle } from './useBitcoinCandles'
import { useBitcoinData } from './useBitcoinData'
import styles from './BitcoinPage.module.css'

type Period = '7d' | '30d' | '90d' | '365d'
type ChartMode = 'line' | 'candles'

interface ChartPoint {
  timestamp: number
  label: string
  actual?: number
  forecast?: number
  lower?: number
  upper?: number
  [key: string]: number | string | undefined
}

interface CandleChartPoint {
  timestamp: number
  label: string
  open: number
  high: number
  low: number
  close: number
  range: [number, number]
}

interface CandleShapeProps {
  x?: number
  y?: number
  width?: number
  height?: number
  payload?: CandleChartPoint
}

interface HistorySeries {
  snapshot: ForecastSnapshot
  dataKey: string
}

interface TooltipItem {
  name?: string | number
  dataKey?: string | number
  value?: string | number | null
  payload?: ChartPoint
}

interface BitcoinTooltipProps {
  active?: boolean
  payload?: TooltipItem[]
}

interface StatProps {
  label: string
  value: string
  hint?: string
  tone?: 'positive' | 'negative'
}

const HISTORY_LINES = 5
const FORECAST_SAVE_INTERVAL_MS = 24 * 60 * 60 * 1000

const PERIOD_OPTIONS: SegmentOption<Period>[] = [
  { value: '7d', label: '7 дней' },
  { value: '30d', label: '30 дней' },
  { value: '90d', label: '90 дней' },
  { value: '365d', label: 'Год' }
]

const MODE_OPTIONS: SegmentOption<ChartMode>[] = [
  { value: 'line', label: 'Линия' },
  { value: 'candles', label: 'Свечи' }
]

const PERIOD_DAYS: Record<Period, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  '365d': 365
}

const dayFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' })
const fullDateFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
const timeFormatter = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' })
const usdFormatter = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const compactFormatter = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 })

const formatUsd = (value: number) => usdFormatter.format(value)
const formatCompact = (value: number) => compactFormatter.format(value)
const formatPercent = (value: number) => `${value > 0 ? '+' : ''}${(value * 100).toFixed(1)}%`
const formatError = (value: number) => `${(value * 100).toFixed(1)}%`
const formatUpdatedAt = (timestamp: number | null) => (timestamp ? timeFormatter.format(new Date(timestamp)) : '—')
const dateKey = (timestamp: number) => new Date(timestamp).toISOString().slice(0, 10)

const buildChartData = (
  points: PricePoint[],
  period: Period,
  forecast: ForecastPoint[],
  historySeries: HistorySeries[],
  offsetDays: number
): ChartPoint[] => {
  const end = Math.max(0, points.length - offsetDays)
  const start = Math.max(0, end - PERIOD_DAYS[period])
  const visible = points.slice(start, end)
  const rowsByDate = new Map<string, ChartPoint>()

  const getRow = (timestamp: number): ChartPoint => {
    const key = dateKey(timestamp)
    const existing = rowsByDate.get(key)
    if (existing) return existing

    const row: ChartPoint = {
      timestamp,
      label: dayFormatter.format(new Date(timestamp))
    }
    rowsByDate.set(key, row)
    return row
  }

  for (const point of visible) {
    getRow(point.timestamp).actual = point.price
  }

  const lastVisible = visible[visible.length - 1]
  if (lastVisible && offsetDays === 0) {
    const row = getRow(lastVisible.timestamp)
    row.forecast = lastVisible.price
    row.lower = lastVisible.price
    row.upper = lastVisible.price
  }

  if (offsetDays === 0) {
    for (const point of forecast) {
      const row = getRow(point.timestamp)
      row.forecast = point.price
      row.lower = point.lower
      row.upper = point.upper
    }
  }

  for (const { snapshot, dataKey } of historySeries) {
    for (const point of snapshot.points) {
      const row = rowsByDate.get(dateKey(point.timestamp))
      if (row) row[dataKey] = point.price
    }
  }

  return [...rowsByDate.values()].sort((a, b) => a.timestamp - b.timestamp)
}

function BitcoinTooltip({ active, payload }: BitcoinTooltipProps) {
  if (!active || !payload?.length) return null

  const row = payload[0]?.payload
  if (!row) return null

  const historyItems = payload.filter(
    item => String(item.dataKey).startsWith('history') && item.value !== null && item.value !== undefined
  )

  return (
    <div className={styles.tooltip}>
      <span className={styles.tooltipDate}>{fullDateFormatter.format(new Date(row.timestamp))}</span>
      {row.actual !== undefined && (
        <span className={styles.tooltipRow}>
          <span className={styles.tooltipDot} style={{ background: 'var(--primary)' }} />
          Курс
          <strong>{formatUsd(row.actual)}</strong>
        </span>
      )}
      {row.forecast !== undefined && (
        <span className={styles.tooltipRow}>
          <span className={styles.tooltipDot} style={{ background: 'var(--chart-2)' }} />
          Прогноз
          <strong>{formatUsd(row.forecast)}</strong>
        </span>
      )}
      {row.lower !== undefined && row.upper !== undefined && (
        <span className={styles.tooltipRange}>
          Диапазон: {formatUsd(row.lower)} — {formatUsd(row.upper)}
        </span>
      )}
      {historyItems.map(item => (
        <span key={String(item.dataKey)} className={styles.tooltipRow}>
          <span className={styles.tooltipDot} style={{ background: 'var(--chart-5)' }} />
          <span className={styles.tooltipHistoryName}>{item.name}</span>
          <strong>{formatUsd(Number(item.value))}</strong>
        </span>
      ))}
    </div>
  )
}

function CandleShape(props: CandleShapeProps) {
  const { x = 0, y = 0, width = 0, height = 0, payload } = props
  if (!payload || height <= 0) return null

  const { open, close, high, low } = payload
  const span = high - low
  const priceToY = (price: number) => (span > 0 ? y + height - ((price - low) / span) * height : y + height / 2)

  const yHigh = y
  const yLow = y + height
  const yOpen = priceToY(open)
  const yClose = priceToY(close)
  const bodyTop = Math.min(yOpen, yClose)
  const bodyHeight = Math.max(1, Math.abs(yClose - yOpen))
  const bodyWidth = Math.max(1, Math.min(width * 0.7, 14))
  const centerX = x + width / 2
  const up = close >= open
  const color = up ? 'var(--chart-positive)' : 'var(--chart-negative)'

  return (
    <g>
      <line x1={centerX} x2={centerX} y1={yHigh} y2={yLow} stroke={color} strokeWidth={1} />
      <rect x={centerX - bodyWidth / 2} y={bodyTop} width={bodyWidth} height={bodyHeight} fill={color} />
    </g>
  )
}

interface CandleTooltipProps {
  active?: boolean
  payload?: TooltipItem[]
}

function CandleTooltip({ active, payload }: CandleTooltipProps) {
  if (!active || !payload?.length) return null

  const row = payload[0]?.payload as CandleChartPoint | undefined
  if (!row) return null

  const up = row.close >= row.open

  return (
    <div className={styles.tooltip}>
      <span className={styles.tooltipDate}>{fullDateFormatter.format(new Date(row.timestamp))}</span>
      <span className={styles.tooltipRow}>
        <span className={styles.tooltipDot} style={{ background: up ? 'var(--chart-positive)' : 'var(--chart-negative)' }} />
        Открытие
        <strong>{formatUsd(row.open)}</strong>
      </span>
      <span className={styles.tooltipRow}>
        <span className={styles.tooltipDot} style={{ background: 'transparent' }} />
        Закрытие
        <strong>{formatUsd(row.close)}</strong>
      </span>
      <span className={styles.tooltipRow}>
        <span className={styles.tooltipDot} style={{ background: 'transparent' }} />
        Максимум
        <strong>{formatUsd(row.high)}</strong>
      </span>
      <span className={styles.tooltipRow}>
        <span className={styles.tooltipDot} style={{ background: 'transparent' }} />
        Минимум
        <strong>{formatUsd(row.low)}</strong>
      </span>
    </div>
  )
}

function Stat({ label, value, hint, tone }: StatProps) {
  return (
    <div className={styles.stat}>
      <span className={styles.statLabel}>{label}</span>
      <span className={`${styles.statValue} ${tone ? styles[tone] : ''}`}>{value}</span>
      {hint && <span className={styles.statHint}>{hint}</span>}
    </div>
  )
}

export default function BitcoinPage() {
  const { points, source, loading, refreshing, error, updatedAt, refresh } = useBitcoinData()
  const [period, setPeriod] = useState<Period>('90d')
  const [mode, setMode] = useState<ChartMode>('line')
  const [history, setHistory] = useState<ForecastSnapshot[]>(() => loadForecastHistory())
  const [showHistory, setShowHistory] = useState(true)
  const [offsetDays, setOffsetDays] = useState(0)
  const [dragging, setDragging] = useState(false)
  const dragRef = useRef<{ startX: number; startOffset: number; width: number } | null>(null)
  const { candles, loading: candlesLoading, error: candlesError } = useBitcoinCandles(mode === 'candles')

  const dataLength = mode === 'candles' && candles.length > 0 ? candles.length : points.length
  const maxOffset = Math.max(0, dataLength - PERIOD_DAYS[period])
  const safeOffset = Math.min(offsetDays, maxOffset)
  const clampOffset = (value: number) => Math.max(0, Math.min(maxOffset, value))
  const panStep = Math.max(1, Math.round(PERIOD_DAYS[period] / 2))

  const handlePeriodChange = (next: Period) => {
    setPeriod(next)
    setOffsetDays(0)
  }

  const handleModeChange = (next: ChartMode) => {
    setMode(next)
    setOffsetDays(0)
  }

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    dragRef.current = {
      startX: event.clientX,
      startOffset: safeOffset,
      width: event.currentTarget.clientWidth || 1
    }
    setDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const pxPerDay = drag.width / PERIOD_DAYS[period]
    const shift = Math.round((event.clientX - drag.startX) / pxPerDay)
    setOffsetDays(clampOffset(drag.startOffset + shift))
  }

  const handlePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return
    dragRef.current = null
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  useEffect(() => {
    setOffsetDays(value => Math.min(value, maxOffset))
  }, [maxOffset])

  const stats = useMemo(() => {
    if (points.length === 0) return null

    const current = points[points.length - 1]
    const previous = points.length > 1 ? points[points.length - 2] : null
    const priceDaysAgo = (days: number) => points[Math.max(0, points.length - 1 - days)]?.price ?? current.price
    const change = (days: number) => {
      const base = priceDaysAgo(days)
      return base > 0 ? (current.price - base) / base : 0
    }

    const last30 = points.slice(-30)
    const forecast = forecastPrices(points, FORECAST_HORIZON_DAYS, FORECAST_LOOKBACK_DAYS)
    const forecastEnd = forecast[forecast.length - 1] ?? null

    return {
      current: current.price,
      currentTimestamp: current.timestamp,
      change24h: previous && previous.price > 0 ? (current.price - previous.price) / previous.price : 0,
      change7d: change(7),
      change30d: change(30),
      low30: Math.min(...last30.map(point => point.price)),
      high30: Math.max(...last30.map(point => point.price)),
      forecast,
      forecastEnd
    }
  }, [points])

  useEffect(() => {
    if (!stats || stats.forecast.length === 0) return

    const existing = loadForecastHistory()
    const latest = existing[existing.length - 1]
    if (latest && Date.now() - latest.createdAt < FORECAST_SAVE_INTERVAL_MS) return

    const createdAt = Date.now()
    const snapshot: ForecastSnapshot = {
      id: String(createdAt),
      createdAt,
      baseTimestamp: stats.currentTimestamp,
      basePrice: stats.current,
      horizonDays: stats.forecast.length,
      points: stats.forecast
    }
    setHistory(saveForecastSnapshot(snapshot))
  }, [stats])

  const pastHistory = useMemo(() => {
    if (!stats) return []
    return history.filter(snapshot => snapshot.baseTimestamp < stats.currentTimestamp)
  }, [history, stats])

  const historySeries = useMemo<HistorySeries[]>(() => {
    if (!showHistory) return []
    return pastHistory
      .slice(-HISTORY_LINES)
      .map((snapshot, index) => ({ snapshot, dataKey: `history${index}` }))
  }, [pastHistory, showHistory])

  const forecastAccuracy = useMemo(() => {
    if (!stats) return null

    const actualByDate = new Map(points.map(point => [dateKey(point.timestamp), point.price]))
    const latest = pastHistory[pastHistory.length - 1]
    if (!latest) return null

    const errors: number[] = []
    for (const point of latest.points) {
      const actual = actualByDate.get(dateKey(point.timestamp))
      if (actual !== undefined && actual > 0) {
        errors.push(Math.abs(point.price - actual) / actual)
      }
    }

    if (errors.length === 0) return null

    return {
      meanError: errors.reduce((sum, value) => sum + value, 0) / errors.length,
      points: errors.length,
      createdAt: latest.createdAt
    }
  }, [pastHistory, points, stats])

  const chartData = useMemo(
    () => (stats ? buildChartData(points, period, stats.forecast, historySeries, safeOffset) : []),
    [points, period, stats, historySeries, safeOffset]
  )

  const candleData = useMemo<CandleChartPoint[]>(() => {
    if (candles.length === 0) return []
    const end = Math.max(0, candles.length - safeOffset)
    const start = Math.max(0, end - PERIOD_DAYS[period])

    return candles.slice(start, end).map((candle: Candle) => ({
      timestamp: candle.timestamp,
      label: dayFormatter.format(new Date(candle.timestamp)),
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
      range: [candle.low, candle.high]
    }))
  }, [candles, period, safeOffset])

  const candleDomain = useMemo<[number, number]>(() => {
    if (candleData.length === 0) return [0, 1]
    let min = Number.POSITIVE_INFINITY
    let max = Number.NEGATIVE_INFINITY
    for (const candle of candleData) {
      if (candle.low < min) min = candle.low
      if (candle.high > max) max = candle.high
    }
    const padding = (max - min) * 0.06 || max * 0.01
    return [min - padding, max + padding]
  }, [candleData])

  const visibleRange = useMemo(() => {
    const source = mode === 'candles'
      ? candles.map(candle => candle.timestamp)
      : points.map(point => point.timestamp)
    if (source.length === 0) return null
    const end = Math.max(1, source.length - safeOffset)
    const start = Math.max(0, end - PERIOD_DAYS[period])
    const from = source[start]
    const to = source[end - 1]
    if (from === undefined || to === undefined) return null
    return `${dayFormatter.format(new Date(from))} — ${dayFormatter.format(new Date(to))}`
  }, [mode, candles, points, period, safeOffset])

  const todayLabel = useMemo(() => {
    const last = points[points.length - 1]
    return last ? dayFormatter.format(new Date(last.timestamp)) : null
  }, [points])

  if (loading && !stats) {
    return (
      <div className={styles.page}>
        <div className={styles.state}>
          <div className="loading-spinner" />
          <p className={styles.stateText}>Загружаем курс биткоина…</p>
        </div>
      </div>
    )
  }

  if (!stats) {
    return (
      <div className={styles.page}>
        <div className={styles.state}>
          <h1 className={styles.stateTitle}>Курс недоступен</h1>
          <p className={styles.stateText}>{error ?? 'Не удалось получить данные.'}</p>
          <button type="button" className={styles.retry} onClick={refresh}>
            <RefreshCw size={16} />
            Повторить
          </button>
        </div>
      </div>
    )
  }

  const forecastChange = stats.forecastEnd ? (stats.forecastEnd.price - stats.current) / stats.current : 0

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.headerText}>
          <span className={styles.eyebrow}>Криптовалюта</span>
          <h1 className={styles.title}>Биткоин</h1>
        </div>
        <button type="button" className={styles.refresh} onClick={refresh} disabled={refreshing}>
          <RefreshCw size={16} className={refreshing ? styles.spinning : undefined} />
          {refreshing ? 'Обновляем…' : 'Обновить'}
        </button>
      </header>

      {error && <div className={styles.error} role="alert">{error}</div>}

      <section className={styles.hero} aria-label="Текущий курс">
        <div className={styles.priceBlock}>
          <span className={styles.price}>{formatUsd(stats.current)}</span>
          <span className={`${styles.change} ${stats.change24h >= 0 ? styles.positive : styles.negative}`}>
            {stats.change24h >= 0 ? <ArrowUpRight size={18} /> : <ArrowDownRight size={18} />}
            {formatPercent(stats.change24h)} за 24 часа
          </span>
        </div>
        <div className={styles.meta}>
          <span>Обновлено: {formatUpdatedAt(updatedAt)}</span>
          <span>Источник: {source ?? 'публичный API'}</span>
        </div>
      </section>

      <section className={styles.stats} aria-label="Показатели">
        <Stat
          label="7 дней"
          value={formatPercent(stats.change7d)}
          tone={stats.change7d >= 0 ? 'positive' : 'negative'}
        />
        <Stat
          label="30 дней"
          value={formatPercent(stats.change30d)}
          tone={stats.change30d >= 0 ? 'positive' : 'negative'}
        />
        <Stat
          label={`Прогноз на ${FORECAST_HORIZON_DAYS} дней`}
          value={stats.forecastEnd ? formatUsd(stats.forecastEnd.price) : '—'}
          hint={stats.forecastEnd ? `${formatPercent(forecastChange)} к текущему` : undefined}
          tone={forecastChange >= 0 ? 'positive' : 'negative'}
        />
        <Stat label="Диапазон 30 дней" value={`${formatUsd(stats.low30)} — ${formatUsd(stats.high30)}`} />
        <Stat
          label="Ошибка прогноза"
          value={forecastAccuracy ? formatError(forecastAccuracy.meanError) : '—'}
          hint={forecastAccuracy ? `точек: ${forecastAccuracy.points}` : 'нет истории'}
        />
      </section>

      <section className={styles.chartCard}>
        <div className={styles.chartHeader}>
          <div>
            <h2 className={styles.chartTitle}>Динамика курса</h2>
            <p className={styles.chartSubtitle}>
              {mode === 'candles'
                ? 'Японские свечи: open / high / low / close за день. График можно листать.'
                : `Цена в USD. Пунктир — прогноз на ${FORECAST_HORIZON_DAYS} дней, бледные линии — прошлые прогнозы.`}
              {' '}Тяните влево-вправо или используйте стрелки.
            </p>
          </div>
          <div className={styles.chartTools}>
            <SegmentedControl
              options={MODE_OPTIONS}
              value={mode}
              onChange={handleModeChange}
              ariaLabel="Тип графика"
              size="sm"
            />
            {mode === 'line' && (
              <button
                type="button"
                className={`${styles.historyToggle} ${showHistory ? styles.historyToggleOn : ''}`}
                aria-pressed={showHistory}
                onClick={() => setShowHistory(value => !value)}
              >
                <History size={15} />
                Прошлые прогнозы
              </button>
            )}
            <SegmentedControl
              options={PERIOD_OPTIONS}
              value={period}
              onChange={handlePeriodChange}
              ariaLabel="Период графика"
              size="sm"
            />
          </div>
        </div>

        <div className={styles.panRow}>
          <div className={styles.panControls}>
            <button
              type="button"
              className={styles.panButton}
              onClick={() => setOffsetDays(clampOffset(safeOffset + panStep))}
              disabled={safeOffset >= maxOffset}
              aria-label="Показать более ранний период"
              title="Раньше"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className={styles.panButton}
              onClick={() => setOffsetDays(clampOffset(safeOffset - panStep))}
              disabled={safeOffset === 0}
              aria-label="Показать более поздний период"
              title="Позже"
            >
              <ChevronRight size={16} />
            </button>
          </div>
          {visibleRange && <span className={styles.rangeLabel}>{visibleRange}</span>}
          {safeOffset > 0 && (
            <button
              type="button"
              className={styles.resetView}
              onClick={() => setOffsetDays(0)}
            >
              К текущему
            </button>
          )}
        </div>

        <div
          className={`${styles.chart} ${styles.chartDraggable} ${dragging ? styles.chartDragging : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
        >
          {mode === 'candles' ? (
            candleData.length === 0 ? (
              <div className={styles.chartMessage}>
                {candlesLoading ? 'Загружаем свечи…' : (candlesError ?? 'Свечи недоступны')}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={340}>
                <ComposedChart data={candleData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={32}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={formatCompact}
                    width={64}
                    domain={candleDomain}
                  />
                  <Tooltip content={<CandleTooltip />} cursor={{ stroke: 'var(--border)' }} />
                  <Bar
                    dataKey="range"
                    name="Свечи"
                    shape={(props: unknown) => <CandleShape {...(props as CandleShapeProps)} />}
                    isAnimationActive={false}
                    legendType="none"
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )
          ) : (
            <ResponsiveContainer width="100%" height={340}>
              <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={32}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={formatCompact}
                  width={64}
                  domain={['auto', 'auto']}
                />
                <Tooltip content={<BitcoinTooltip />} cursor={{ stroke: 'var(--border)' }} />
                <Legend
                  formatter={value => (value === 'actual' ? 'Курс' : value === 'forecast' ? 'Прогноз' : String(value))}
                  wrapperStyle={{ fontSize: '13px' }}
                />
                {todayLabel && safeOffset === 0 && (
                  <ReferenceLine
                    x={todayLabel}
                    stroke="var(--border)"
                    strokeDasharray="4 4"
                    label={{ value: 'сегодня', position: 'insideTopRight', fill: 'var(--text-muted)', fontSize: 11 }}
                  />
                )}
                <Line
                  type="monotone"
                  dataKey="actual"
                  name="actual"
                  stroke="var(--primary)"
                  strokeWidth={2.5}
                  dot={false}
                  activeDot={{ r: 4 }}
                  isAnimationActive={false}
                />
                {historySeries.map(({ snapshot, dataKey }) => (
                  <Line
                    key={dataKey}
                    type="monotone"
                    dataKey={dataKey}
                    name={`Прогноз от ${dayFormatter.format(new Date(snapshot.createdAt))}`}
                    stroke="var(--chart-5)"
                    strokeWidth={1}
                    strokeDasharray="2 4"
                    strokeOpacity={0.3}
                    dot={false}
                    legendType="none"
                    isAnimationActive={false}
                  />
                ))}
                <Line
                  type="monotone"
                  dataKey="forecast"
                  name="forecast"
                  stroke="var(--chart-2)"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  dot={false}
                  activeDot={{ r: 4 }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="upper"
                  name="upper"
                  stroke="var(--chart-2)"
                  strokeWidth={1}
                  strokeDasharray="3 4"
                  strokeOpacity={0.45}
                  dot={false}
                  legendType="none"
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="lower"
                  name="lower"
                  stroke="var(--chart-2)"
                  strokeWidth={1}
                  strokeDasharray="3 4"
                  strokeOpacity={0.45}
                  dot={false}
                  legendType="none"
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      <section className={styles.note}>
        <Info size={16} />
        <p>
          Прогноз строится линейной регрессией по последним {FORECAST_LOOKBACK_DAYS} дням в логарифмической шкале.
          Горизонт — {FORECAST_HORIZON_DAYS} дней, пунктирные границы — ориентировочный 95%-й интервал.
          Прошлые прогнозы сохраняются в этом браузере. Это не инвестиционная рекомендация.
        </p>
      </section>
    </div>
  )
}
