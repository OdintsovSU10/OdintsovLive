import { memo, type FC } from 'react'
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { readingFromRow, type ChartRow, type CursorReading } from './chartData'
import { formatCompact, formatDayShort } from './format'
import { useChartCursor } from './useChartCursor'
import styles from './charts.module.css'

interface IPriceChartProps {
  rows: ChartRow[]
  /** Показывать веер прогноза (только на текущем отрезке) */
  showForecast: boolean
  /** Дата начала прошлого прогноза (подпись); null — проверка выключена */
  checkLabel: string | null
  lastDay: string | null
  onCursor: (reading: CursorReading | null) => void
}

const AXIS_TICK = { fontSize: 11, fill: 'var(--text-secondary)' }
const CURSOR = { stroke: 'var(--border)' }
const renderNothing = () => null

const PriceChartView: FC<IPriceChartProps> = ({ rows, showForecast, checkLabel, lastDay, onCursor }) => {
  const handlers = useChartCursor(rows, readingFromRow, onCursor)
  const showCheck = showForecast && checkLabel !== null

  return (
    <>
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
              domain={['auto', 'auto']}
            />
            <Tooltip content={renderNothing} cursor={CURSOR} />
            {showForecast && lastDay && (
              <ReferenceLine
                x={lastDay}
                stroke="var(--border)"
                strokeDasharray="4 4"
                label={{ value: 'сегодня', position: 'insideTopLeft', fill: 'var(--text-muted)', fontSize: 11 }}
              />
            )}
            {showForecast && (
              <>
                <Area
                  type="monotone"
                  dataKey="band90"
                  stroke="none"
                  fill="var(--chart-2)"
                  fillOpacity={0.12}
                  activeDot={false}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="band50"
                  stroke="none"
                  fill="var(--chart-2)"
                  fillOpacity={0.25}
                  activeDot={false}
                  isAnimationActive={false}
                />
              </>
            )}
            {showCheck && (
              <Area
                type="monotone"
                dataKey="checkBand"
                stroke="none"
                fill="var(--chart-5)"
                fillOpacity={0.1}
                activeDot={false}
                isAnimationActive={false}
              />
            )}
            <Line
              type="monotone"
              dataKey="price"
              stroke="var(--text-primary)"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4 }}
              isAnimationActive={false}
            />
            {showForecast && (
              <Line
                type="monotone"
                dataKey="median"
                stroke="var(--chart-2)"
                strokeWidth={2}
                strokeDasharray="6 4"
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
            )}
            {showCheck && (
              <Line
                type="monotone"
                dataKey="checkMedian"
                stroke="var(--chart-5)"
                strokeWidth={1.5}
                strokeDasharray="4 3"
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <ul className={styles.legend} aria-label="Обозначения графика">
        <li className={styles.legendItem}>
          <span className={styles.swatch} />
          Курс
        </li>
        {showForecast && (
          <>
            <li className={styles.legendItem}>
              <span className={`${styles.swatch} ${styles.swatchMedian}`} />
              Медиана прогноза
            </li>
            <li className={styles.legendItem}>
              <span className={`${styles.swatch} ${styles.swatchBand} ${styles.swatchBand50}`} />
              50%
            </li>
            <li className={styles.legendItem}>
              <span className={`${styles.swatch} ${styles.swatchBand} ${styles.swatchBand90}`} />
              90%
            </li>
          </>
        )}
        {showCheck && (
          <li className={styles.legendItem}>
            <span className={`${styles.swatch} ${styles.swatchCheck}`} />
            Прогноз от {checkLabel}
          </li>
        )}
      </ul>
    </>
  )
}

export const PriceChart = memo(PriceChartView)
