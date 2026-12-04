import type { ReactElement } from 'react'
import { Area, CartesianGrid, Line, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import { ANALOG_COUNT } from './analogs'
import { analogPathKey, type IOverlayFlags } from './chartData'
import { intradayTicks } from './axisTicks'
import { formatAxisKey, formatAxisPrice } from './format'
import type { Interval } from './intervals'

/** Слева ось Y шириной 56, справа поле 8 — те же значения в useChartViewport и в панели объёма */
export const Y_AXIS_WIDTH = 56
/** Сверху — полоса под подпись диапазона и «К текущему» (поверх графика, в ChartCard) */
export const CHART_MARGIN = { top: 22, right: 8, left: 0, bottom: 0 }
export const SYNC_ID = 'crypto-chart'

const AXIS_TICK = { fontSize: 11, fill: 'var(--text-secondary)' }
export const CURSOR = { stroke: 'var(--text-muted)', strokeWidth: 1, strokeDasharray: '3 3' }
/** Активная точка линии курса */
export const ACTIVE_DOT = { r: 3 }
export const renderNothing = () => null

/** Карточка закреплена в углу графика (ChartTooltip), recharts держит обёртку в (0, 0) */
const TOOLTIP_POSITION = { x: 0, y: 0 }

interface IAxesOptions {
  log: boolean
  domain: [number, number] | ['auto', 'auto']
  tooltip: ReactElement
  interval: Interval
  /** Ключи строк графика — из них выбираются подписи внутридневной оси X */
  keys: string[]
  /** Касание: карточка держится до отпускания (см. ниже) */
  keepActive: boolean
  /** Идёт линейка: карточки и вертикальной линии курсора нет */
  tooltipHidden: boolean
}

/** Сетка, оси и подсказка с карточкой показаний; общие для линии и свечей */
/**
 * keepActive — на сенсорном экране браузер после касания шлёт mouseleave и прячет карточку сразу;
 * держим её видимой, гасит её сам ChartTooltip (через 2,5 с после отпускания)
 */
export const renderAxes = ({ log, domain, tooltip, interval, keys, keepActive, tooltipHidden }: IAxesOptions) => [
  <CartesianGrid key="grid" strokeDasharray="3 3" stroke="var(--border)" vertical={false} />,
  <XAxis
    key="x"
    dataKey="day"
    scale="band"
    tick={AXIS_TICK}
    ticks={intradayTicks(keys, interval)}
    tickFormatter={(key: string) => formatAxisKey(key, interval)}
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
  <Tooltip
    key="tooltip"
    content={tooltip}
    active={tooltipHidden ? false : keepActive ? true : undefined}
    cursor={tooltipHidden ? false : CURSOR}
    position={TOOLTIP_POSITION}
    isAnimationActive={false}
    allowEscapeViewBox={{ x: false, y: false }}
  />
]

/** Граница факта и прогноза: на дневных — «сегодня», на внутридневных — «сейчас» */
export const renderTodayLine = (lastDay: string | null, interval: Interval) =>
  lastDay ? (
    <ReferenceLine
      key="today"
      x={lastDay}
      stroke="var(--border)"
      strokeDasharray="4 4"
      label={{ value: interval === '1d' ? 'сегодня' : 'сейчас', position: interval === '1d' ? 'insideTopLeft' : 'insideTopRight', fill: 'var(--text-muted)', fontSize: 11 }}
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
      strokeWidth={1}
      strokeOpacity={0.6}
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

/** Прогноз «по аналогам»: тонкие пути аналогов и сплошная медиана поверх */
export const renderAnalogLines = (show: boolean) =>
  show && [
    ...Array.from({ length: ANALOG_COUNT }, (_, index) => (
      <Line
        key={analogPathKey(index)}
        type="monotone"
        dataKey={analogPathKey(index)}
        stroke="var(--chart-7)"
        strokeWidth={1}
        strokeOpacity={0.18}
        dot={false}
        activeDot={false}
        isAnimationActive={false}
      />
    )),
    <Line
      key="analog"
      type="monotone"
      dataKey="analog"
      stroke="var(--chart-7)"
      strokeWidth={2}
      dot={false}
      activeDot={false}
      isAnimationActive={false}
    />
  ]
