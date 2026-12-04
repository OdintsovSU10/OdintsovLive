import { Area, CartesianGrid, Line, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import type { IOverlayFlags } from './chartData'
import { formatAxisPrice, formatDayShort } from './format'

/** Слева ось Y шириной 56, справа поле 8 — те же значения в useChartViewport и в панели объёма */
export const Y_AXIS_WIDTH = 56
/** Сверху — полоса под подпись диапазона и «К текущему» (поверх графика, в ChartCard) */
export const CHART_MARGIN = { top: 22, right: 8, left: 0, bottom: 0 }
export const SYNC_ID = 'crypto-chart'

const AXIS_TICK = { fontSize: 11, fill: 'var(--text-secondary)' }
export const CURSOR = { stroke: 'var(--border)' }
export const renderNothing = () => null

/** Сетка, оси и невидимая подсказка (показания идут в шапку); общие для линии и свечей */
export const renderAxes = (log: boolean, domain: [number, number] | ['auto', 'auto']) => [
  <CartesianGrid key="grid" strokeDasharray="3 3" stroke="var(--border)" vertical={false} />,
  <XAxis
    key="x"
    dataKey="day"
    scale="band"
    tick={AXIS_TICK}
    tickFormatter={formatDayShort}
    axisLine={false}
    tickLine={false}
    minTickGap={32}
  />,
  <YAxis
    key="y"
    scale={log ? 'log' : 'linear'}
    tick={AXIS_TICK}
    axisLine={false}
    tickLine={false}
    tickFormatter={formatAxisPrice}
    width={Y_AXIS_WIDTH}
    domain={domain}
  />,
  <Tooltip key="tooltip" content={renderNothing} cursor={CURSOR} />
]

export const renderTodayLine = (lastDay: string | null) =>
  lastDay ? (
    <ReferenceLine
      key="today"
      x={lastDay}
      stroke="var(--border)"
      strokeDasharray="4 4"
      label={{ value: 'сегодня', position: 'insideTopLeft', fill: 'var(--text-muted)', fontSize: 11 }}
    />
  ) : null

/** Полосы 90% и 50% веера и полоса прошлого прогноза */
export const renderForecastBands = (showForecast: boolean, showCheck: boolean) => [
  showForecast && (
    <Area
      key="band90"
      type="monotone"
      dataKey="band90"
      stroke="none"
      fill="var(--chart-2)"
      fillOpacity={0.12}
      activeDot={false}
      isAnimationActive={false}
    />
  ),
  showForecast && (
    <Area
      key="band50"
      type="monotone"
      dataKey="band50"
      stroke="none"
      fill="var(--chart-2)"
      fillOpacity={0.25}
      activeDot={false}
      isAnimationActive={false}
    />
  ),
  showCheck && (
    <Area
      key="checkBand"
      type="monotone"
      dataKey="checkBand"
      stroke="none"
      fill="var(--chart-5)"
      fillOpacity={0.1}
      activeDot={false}
      isAnimationActive={false}
    />
  )
]

/** Пунктир медианы прогноза и медианы прошлого прогноза */
export const renderForecastLines = (showForecast: boolean, showCheck: boolean) => [
  showForecast && (
    <Line
      key="median"
      type="monotone"
      dataKey="median"
      stroke="var(--chart-2)"
      strokeWidth={2}
      strokeDasharray="6 4"
      dot={false}
      activeDot={false}
      isAnimationActive={false}
    />
  ),
  showCheck && (
    <Line
      key="checkMedian"
      type="monotone"
      dataKey="checkMedian"
      stroke="var(--chart-5)"
      strokeWidth={1.5}
      strokeDasharray="4 3"
      dot={false}
      activeDot={false}
      isAnimationActive={false}
    />
  )
]

export const renderSmaLines = (flags: IOverlayFlags) => [
  flags.sma50 && (
    <Line
      key="sma50"
      type="monotone"
      dataKey="sma50"
      stroke="var(--chart-3)"
      strokeWidth={1.5}
      dot={false}
      activeDot={false}
      isAnimationActive={false}
    />
  ),
  flags.sma200 && (
    <Line
      key="sma200"
      type="monotone"
      dataKey="sma200"
      stroke="var(--chart-4)"
      strokeWidth={1.5}
      dot={false}
      activeDot={false}
      isAnimationActive={false}
    />
  )
]
