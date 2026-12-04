import { memo, useCallback, useMemo, type FC } from 'react'
import { Bar, ComposedChart, ResponsiveContainer } from 'recharts'
import { candleDomain, type CandleRow, type IOverlayFlags } from './chartData'
import { CandleShape, type CandleShapeProps } from './CandleShape'
import {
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

interface ICandleChartProps {
  rows: CandleRow[]
  overlays: IOverlayFlags
  loading: boolean
  error: string | null
  showForecast: boolean
  /** Дата начала прошлого прогноза (подпись); null — проверка выключена */
  checkLabel: string | null
  lastDay: string | null
  interval: Interval
  /** Идёт линейка: карточка значений скрыта */
  tooltipHidden: boolean
  onGeometry: (geometry: IChartGeometry | null) => void
}

const CandleChartView: FC<ICandleChartProps> = ({
  rows,
  overlays,
  loading,
  error,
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
          <ComposedChart data={rows} syncId={SYNC_ID} margin={CHART_MARGIN} accessibilityLayer={false}>
            {renderAxes({ log: overlays.log, domain: candleDomain(rows, overlays), tooltip, interval, keys, keepActive: touch, tooltipHidden })}
            <GeometryProbe log={overlays.log} onChange={onGeometry} />
            {showForecast && renderTodayLine(lastDay, interval)}
            {renderForecastBands(showForecast, showCheck)}
            <Bar dataKey="range" name="Свечи" shape={renderCandle} isAnimationActive={false} legendType="none" />
            {renderSmaLines(overlays)}
            {renderForecastLines(showForecast, showCheck)}
            {renderAnalogLines(hasAnalogs)}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <VolumePanel rows={rows} />

      <ChartLegend
        candles
        overlays={overlays}
        showForecast={showForecast}
        showAnalogs={hasAnalogs}
        checkLabel={showCheck ? checkLabel : null}
      />
    </>
  )
}

export const CandleChart = memo(CandleChartView)
