import { memo, useCallback, type FC } from 'react'
import { Bar, ComposedChart, ResponsiveContainer } from 'recharts'
import { candleDomain, readingFromCandle, type CandleRow, type CursorReading, type IOverlayFlags } from './chartData'
import { CandleShape, type CandleShapeProps } from './CandleShape'
import {
  CHART_MARGIN,
  SYNC_ID,
  renderAxes,
  renderForecastBands,
  renderForecastLines,
  renderSmaLines,
  renderTodayLine
} from './chartLayers'
import { ChartLegend } from './ChartLegend'
import { useChartCursor } from './useChartCursor'
import { VolumePanel } from './VolumePanel'
import styles from './charts.module.css'

interface ICandleChartProps {
  rows: CandleRow[]
  overlays: IOverlayFlags
  loading: boolean
  error: string | null
  showForecast: boolean
  /** Дата начала прошлого прогноза (подпись); null — проверка выключена */
  checkLabel: string | null
  lastDay: string | null
  onCursor: (reading: CursorReading | null) => void
}

const CandleChartView: FC<ICandleChartProps> = ({
  rows,
  overlays,
  loading,
  error,
  showForecast,
  checkLabel,
  lastDay,
  onCursor
}) => {
  const handlers = useChartCursor(rows, readingFromCandle, onCursor)
  const showCheck = showForecast && checkLabel !== null
  const renderCandle = useCallback(
    (props: unknown) => <CandleShape {...(props as CandleShapeProps)} log={overlays.log} />,
    [overlays.log]
  )

  if (rows.length === 0) {
    return <div className={styles.message}>{loading ? 'Загружаем свечи…' : (error ?? 'Свечи недоступны')}</div>
  }

  return (
    <>
      <div className={styles.plot}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} syncId={SYNC_ID} margin={CHART_MARGIN} accessibilityLayer={false} {...handlers}>
            {renderAxes(overlays.log, candleDomain(rows, overlays))}
            {showForecast && renderTodayLine(lastDay)}
            {renderForecastBands(showForecast, showCheck)}
            <Bar dataKey="range" name="Свечи" shape={renderCandle} isAnimationActive={false} legendType="none" />
            {renderSmaLines(overlays)}
            {renderForecastLines(showForecast, showCheck)}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <VolumePanel rows={rows} handlers={handlers} />

      <ChartLegend candles overlays={overlays} showForecast={showForecast} checkLabel={showCheck ? checkLabel : null} />
    </>
  )
}

export const CandleChart = memo(CandleChartView)
