import type { FC } from 'react'
import { RefreshCw } from 'lucide-react'
import { CandleChart } from './CandleChart'
import { ChartToolbar, type ChartMode } from './ChartToolbar'
import type { CandleRow, ChartRow, CursorReading, IOverlayFlags } from './chartData'
import { formatDayShort } from './format'
import { PriceChart } from './PriceChart'
import type { OverlayKey } from './useOverlays'
import type { useChartViewport } from './useChartViewport'
import styles from './ChartCard.module.css'

interface IChartCardProps {
  view: ReturnType<typeof useChartViewport>
  /** Телефон: компактный тулбар без стрелок */
  compact: boolean
  /** История выбранной монеты: грузится / не загрузилась / готова */
  status: 'loading' | 'error' | 'ready'
  errorText: string | null
  mode: ChartMode
  candlesAvailable: boolean
  dataLength: number
  /** Видимый диапазон дат окна (ключи дней) */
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
  onModeChange: (mode: ChartMode) => void
  onToggleOverlay: (key: OverlayKey) => void
  onOpenOverlays: () => void
  onCursor: (reading: CursorReading | null) => void
  onRetry: () => void
}

export const ChartCard: FC<IChartCardProps> = ({
  view,
  compact,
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
  onModeChange,
  onToggleOverlay,
  onOpenOverlays,
  onCursor,
  onRetry
}) => {
  const current = view.offset === 0
  const checkLabel = checkEnabled && current ? checkDate : null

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
          className={`${styles.chart} ${view.dragging ? styles.chartDragging : ''}`}
          {...view.pointerProps}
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
              onCursor={onCursor}
            />
          ) : (
            <PriceChart
              rows={lineRows}
              overlays={overlays}
              showForecast={current}
              checkLabel={checkLabel}
              lastDay={current ? lastDay : null}
              onCursor={onCursor}
            />
          )}
        </div>
        <div className={styles.badge}>
          {range && <span className={styles.rangeLabel}>{formatDayShort(range[0])} — {formatDayShort(range[1])}</span>}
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
        windowDays={view.windowDays}
        dataLength={dataLength}
        mode={mode}
        candlesAvailable={candlesAvailable}
        overlays={overlays}
        canEarlier={view.canEarlier}
        canLater={view.canLater}
        onWindowChange={view.setWindow}
        onModeChange={onModeChange}
        onToggleOverlay={onToggleOverlay}
        onOpenOverlays={onOpenOverlays}
        onEarlier={view.earlier}
        onLater={view.later}
      />
      <div className={styles.stage}>{renderStage()}</div>
    </section>
  )
}
