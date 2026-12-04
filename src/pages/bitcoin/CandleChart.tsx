import { memo, type FC } from 'react'
import { Bar, CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { candleDomain, readingFromCandle, type CandleRow, type CursorReading } from './chartData'
import { formatCompact, formatDayShort } from './format'
import { CandleShape, type CandleShapeProps } from './CandleShape'
import { useChartCursor } from './useChartCursor'
import styles from './charts.module.css'

interface ICandleChartProps {
  rows: CandleRow[]
  loading: boolean
  error: string | null
  onCursor: (reading: CursorReading | null) => void
}

const AXIS_TICK = { fontSize: 11, fill: 'var(--text-secondary)' }
const CURSOR = { stroke: 'var(--border)' }
const renderNothing = () => null

const renderCandle = (props: unknown) => <CandleShape {...(props as CandleShapeProps)} />

const CandleChartView: FC<ICandleChartProps> = ({ rows, loading, error, onCursor }) => {
  const handlers = useChartCursor(rows, readingFromCandle, onCursor)

  if (rows.length === 0) {
    return <div className={styles.message}>{loading ? 'Загружаем свечи…' : (error ?? 'Свечи недоступны')}</div>
  }

  return (
    <div className={styles.plot}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} {...handlers}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="day"
            tick={AXIS_TICK}
            tickFormatter={formatDayShort}
            axisLine={false}
            tickLine={false}
            minTickGap={32}
          />
          <YAxis
            tick={AXIS_TICK}
            axisLine={false}
            tickLine={false}
            tickFormatter={formatCompact}
            width={56}
            domain={candleDomain(rows)}
          />
          <Tooltip content={renderNothing} cursor={CURSOR} />
          <Bar dataKey="range" name="Свечи" shape={renderCandle} isAnimationActive={false} legendType="none" />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

export const CandleChart = memo(CandleChartView)
