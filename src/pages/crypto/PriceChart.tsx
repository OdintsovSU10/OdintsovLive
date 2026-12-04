import { memo, useMemo, type FC } from 'react'
import { ComposedChart, Line, ResponsiveContainer } from 'recharts'
import type { ChartRow, IOverlayFlags } from './chartData'
import {
  ACTIVE_DOT,
  CHART_MARGIN,
  SYNC_ID,
  renderAnalogLines,
  renderAxes,
  renderForecastBands,
  renderForecastLines,
  renderSmaLines,
  renderTodayLine
} from './chartLayers'
import { ChartLegend } from './ChartLegend'
import { ChartTooltip } from './ChartTooltip'
import { GeometryProbe } from './GeometryProbe'
import type { Interval } from './intervals'
import type { IChartGeometry } from './ruler'
import { useMediaQuery } from './useMediaQuery'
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
  interval: Interval
  /** Идёт линейка: карточка значений скрыта */
  tooltipHidden: boolean
  onGeometry: (geometry: IChartGeometry | null) => void
}

const AUTO_DOMAIN: ['auto', 'auto'] = ['auto', 'auto']

const PriceChartView: FC<IPriceChartProps> = ({
  rows,
  overlays,
  showForecast,
  checkLabel,
  lastDay,
  interval,
  tooltipHidden,
  onGeometry
}) => {
  const touch = useMediaQuery('(pointer: coarse)')
  const showCheck = showForecast && checkLabel !== null
  const showAnalogs = showForecast && overlays.analogs
  const keys = useMemo(() => rows.map(row => row.day), [rows])
  const rowsByDay = useMemo(() => new Map(rows.map(row => [row.day, row])), [rows])
  const hasAnalogs = useMemo(() => showAnalogs && rows.some(row => row.analog !== undefined), [rows, showAnalogs])
  const tooltip = <ChartTooltip rows={rowsByDay} overlays={overlays} checkLabel={showCheck ? checkLabel : null} interval={interval} />

  return (
    <>
      <div className={styles.plot}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} syncId={SYNC_ID} margin={CHART_MARGIN} accessibilityLayer={false}>
            {renderAxes({ log: overlays.log, domain: AUTO_DOMAIN, tooltip, interval, keys, keepActive: touch, tooltipHidden })}
            <GeometryProbe log={overlays.log} onChange={onGeometry} />
            {showForecast && renderTodayLine(lastDay, interval)}
            {renderForecastBands(showForecast, showCheck)}
            <Line
              type="monotone"
              dataKey="price"
              stroke="var(--text-primary)"
              strokeWidth={2}
              dot={false}
              activeDot={ACTIVE_DOT}
              isAnimationActive={false}
            />
            {renderSmaLines(overlays)}
            {renderForecastLines(showForecast, showCheck)}
            {renderAnalogLines(hasAnalogs)}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <VolumePanel rows={rows} />

      <ChartLegend
        candles={false}
        overlays={overlays}
        showForecast={showForecast}
        showAnalogs={hasAnalogs}
        checkLabel={showCheck ? checkLabel : null}
      />
    </>
  )
}

export const PriceChart = memo(PriceChartView)
