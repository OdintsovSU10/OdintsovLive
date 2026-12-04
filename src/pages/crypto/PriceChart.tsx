import { memo, type FC } from 'react'
import { ComposedChart, Line, ResponsiveContainer } from 'recharts'
import { readingFromRow, type ChartRow, type CursorReading, type IOverlayFlags } from './chartData'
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

interface IPriceChartProps {
  rows: ChartRow[]
  overlays: IOverlayFlags
  /** Показывать веер прогноза (только на текущем отрезке) */
  showForecast: boolean
  /** Дата начала прошлого прогноза (подпись); null — проверка выключена */
  checkLabel: string | null
  lastDay: string | null
  onCursor: (reading: CursorReading | null) => void
}

const AUTO_DOMAIN: ['auto', 'auto'] = ['auto', 'auto']

const PriceChartView: FC<IPriceChartProps> = ({ rows, overlays, showForecast, checkLabel, lastDay, onCursor }) => {
  const handlers = useChartCursor(rows, readingFromRow, onCursor)
  const showCheck = showForecast && checkLabel !== null

  return (
    <>
      <div className={styles.plot}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} syncId={SYNC_ID} margin={CHART_MARGIN} accessibilityLayer={false} {...handlers}>
            {renderAxes(overlays.log, AUTO_DOMAIN)}
            {showForecast && renderTodayLine(lastDay)}
            {renderForecastBands(showForecast, showCheck)}
            <Line
              type="monotone"
              dataKey="price"
              stroke="var(--text-primary)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
              isAnimationActive={false}
            />
            {renderSmaLines(overlays)}
            {renderForecastLines(showForecast, showCheck)}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <VolumePanel rows={rows} handlers={handlers} />

      <ChartLegend candles={false} overlays={overlays} showForecast={showForecast} checkLabel={showCheck ? checkLabel : null} />
    </>
  )
}

export const PriceChart = memo(PriceChartView)
