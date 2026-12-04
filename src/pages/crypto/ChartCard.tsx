import { useCallback, useEffect, useState, type FC, type PointerEvent as ReactPointerEvent } from 'react'
import { RefreshCw } from 'lucide-react'
import { CandleChart } from './CandleChart'
import { ChartToolbar, type ChartMode } from './ChartToolbar'
import type { CandleRow, ChartRow, IOverlayFlags } from './chartData'
import { formatRangeKeys } from './format'
import type { Interval } from './intervals'
import { OverlaysSheet } from './OverlaysSheet'
import { PriceChart } from './PriceChart'
import { RulerOverlay } from './RulerOverlay'
import { sameGeometry, type IChartGeometry } from './ruler'
import { useRuler } from './useRuler'
import type { OverlayKey } from './useOverlays'
import type { useChartViewport } from './useChartViewport'
import styles from './ChartCard.module.css'

interface IChartCardProps {
  view: ReturnType<typeof useChartViewport>
  /** Телефон: компактный тулбар без стрелок */
  compact: boolean
  coinId: string
  interval: Interval
  /** У монеты нет свечей Binance: 1ч и 5м недоступны */
  intradayBlocked: boolean
  /** История выбранной монеты: грузится / не загрузилась / готова */
  status: 'loading' | 'error' | 'ready'
  errorText: string | null
  mode: ChartMode
  candlesAvailable: boolean
  dataLength: number
  /** Первая и последняя строка видимого окна (ключи) */
  range: [string, string] | null
  overlays: IOverlayFlags
  lineRows: ChartRow[]
  candleRows: CandleRow[]
  candlesLoading: boolean
  candlesError: string | null
  /** Подпись даты прошлого прогноза; null — истории не хватает */
  checkDate: string | null
  checkEnabled: boolean
  lastDay: string
  overlaysOpen: boolean
  onModeChange: (mode: ChartMode) => void
  onIntervalChange: (interval: Interval) => void
  onToggleOverlay: (key: OverlayKey) => void
  onOpenOverlays: () => void
  onCloseOverlays: () => void
  onRetry: () => void
}

export const ChartCard: FC<IChartCardProps> = ({
  view,
  compact,
  coinId,
  interval,
  intradayBlocked,
  status,
  errorText,
  mode,
  candlesAvailable,
  dataLength,
  range,
  overlays,
  lineRows,
  candleRows,
  candlesLoading,
  candlesError,
  checkDate,
  checkEnabled,
  lastDay,
  overlaysOpen,
  onModeChange,
  onIntervalChange,
  onToggleOverlay,
  onOpenOverlays,
  onCloseOverlays,
  onRetry
}) => {
  const current = view.offset === 0
  const checkLabel = checkEnabled && current ? checkDate : null

  const [geometry, setGeometry] = useState<IChartGeometry | null>(null)
  const handleGeometry = useCallback(
    (next: IChartGeometry | null) => setGeometry(previous => (sameGeometry(previous, next) ? previous : next)),
    []
  )
  const ruler = useRuler(geometry)
  const { clear: clearRuler } = ruler

  // Линейку убирают смена монеты, интервала, режима и окна (листание, зум, кнопка периода)
  useEffect(() => {
    clearRuler()
  }, [coinId, interval, mode, view.windowBars, view.offset, clearRuler])

  const { handlers } = ruler
  const { pointerProps } = view
  const chartPointerProps = {
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!handlers.onPointerDown(event)) pointerProps.onPointerDown(event)
    },
    onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!handlers.onPointerMove(event)) pointerProps.onPointerMove(event)
    },
    onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!handlers.onPointerEnd(event)) pointerProps.onPointerUp(event)
    },
    onPointerCancel: (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!handlers.onPointerEnd(event)) pointerProps.onPointerCancel(event)
    }
  }

  const handleRulerFromSheet = () => {
    ruler.toggleMode()
    onCloseOverlays()
  }

  const renderStage = () => {
    if (status === 'loading') {
      return (
        <div className={styles.state} role="status">
          <div className="loading-spinner" />
        </div>
      )
    }

    if (status === 'error') {
      return (
        <div className={styles.state} role="alert">
          <p className={styles.stateText}>{errorText}</p>
          <button type="button" className={styles.retry} onClick={onRetry}>
            <RefreshCw size={16} />
            Повторить
          </button>
        </div>
      )
    }

    return (
      <>
        <div
          ref={view.chartRef}
          className={`${styles.chart} ${view.dragging ? styles.chartDragging : ''} ${ruler.mode ? styles.chartRuler : ''}`}
          {...chartPointerProps}
        >
          {mode === 'candles' ? (
            <CandleChart
              rows={candleRows}
              overlays={overlays}
              loading={candlesLoading}
              error={candlesError}
              showForecast={current}
              checkLabel={checkLabel}
              lastDay={current ? lastDay : null}
              interval={interval}
              tooltipHidden={ruler.busy}
              onGeometry={handleGeometry}
            />
          ) : (
            <PriceChart
              rows={lineRows}
              overlays={overlays}
              showForecast={current}
              checkLabel={checkLabel}
              lastDay={current ? lastDay : null}
              interval={interval}
              tooltipHidden={ruler.busy}
              onGeometry={handleGeometry}
            />
          )}
          <RulerOverlay geometry={geometry} span={ruler.span} interval={interval} mode={ruler.mode} />
        </div>
        <div className={styles.badge}>
          {range && <span className={styles.rangeLabel}>{formatRangeKeys(range[0], range[1], interval)}</span>}
          {!current && (
            <button type="button" className={styles.reset} onClick={view.reset}>
              К текущему
            </button>
          )}
        </div>
      </>
    )
  }

  return (
    <section className={styles.card} aria-label="График курса">
      <ChartToolbar
        compact={compact}
        interval={interval}
        intradayBlocked={intradayBlocked}
        windowBars={view.windowBars}
        dataLength={dataLength}
        mode={mode}
        candlesAvailable={candlesAvailable}
        overlays={overlays}
        canEarlier={view.canEarlier}
        canLater={view.canLater}
        rulerOn={ruler.mode}
        onWindowChange={view.setWindow}
        onIntervalChange={onIntervalChange}
        onModeChange={onModeChange}
        onToggleOverlay={onToggleOverlay}
        onToggleRuler={ruler.toggleMode}
        onOpenOverlays={onOpenOverlays}
        onEarlier={view.earlier}
        onLater={view.later}
      />
      <div className={styles.stage}>{renderStage()}</div>
      {overlaysOpen && (
        <OverlaysSheet
          overlays={overlays}
          interval={interval}
          intradayBlocked={intradayBlocked}
          rulerOn={ruler.mode}
          onToggle={onToggleOverlay}
          onIntervalChange={onIntervalChange}
          onRuler={handleRulerFromSheet}
          onClose={onCloseOverlays}
        />
      )}
    </section>
  )
}
