import type { FC } from 'react'
import { CandleChart } from './CandleChart'
import { ChartToolbar, type ChartMode } from './ChartToolbar'
import type { CandleRow, ChartRow, CursorReading, IOverlayFlags } from './chartData'
import { PriceChart } from './PriceChart'
import type { OverlayKey } from './useOverlays'
import type { useChartViewport } from './useChartViewport'
import styles from './BitcoinPage.module.css'

interface IChartCardProps {
  view: ReturnType<typeof useChartViewport>
  mode: ChartMode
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
  onCursor: (reading: CursorReading | null) => void
}

export const ChartCard: FC<IChartCardProps> = ({
  view,
  mode,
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
  onCursor
}) => {
  const current = view.offset === 0
  const checkLabel = checkEnabled && current ? checkDate : null

  return (
    <section className={styles.chartCard} aria-label="График курса">
      <ChartToolbar
        windowDays={view.windowDays}
        dataLength={dataLength}
        mode={mode}
        overlays={overlays}
        range={range}
        canEarlier={view.canEarlier}
        canLater={view.canLater}
        showReset={!current}
        onWindowChange={view.setWindow}
        onModeChange={onModeChange}
        onToggleOverlay={onToggleOverlay}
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
    </section>
  )
}
