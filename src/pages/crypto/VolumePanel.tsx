import { memo, type FC } from 'react'
import { Bar, Cell, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { MouseHandlerDataParam } from 'recharts'
import { CHART_MARGIN, CURSOR, SYNC_ID, Y_AXIS_WIDTH, renderNothing } from './chartLayers'
import styles from './charts.module.css'

interface IVolumeRow {
  day: string
  volume?: number
  up?: boolean
}

interface IVolumePanelProps {
  /** Те же строки, что у основного графика: дни и окно совпадают, столбиков у дней прогноза нет */
  rows: IVolumeRow[]
  handlers: {
    onMouseMove: (state: MouseHandlerDataParam) => void
    onTouchMove: (state: MouseHandlerDataParam) => void
    onMouseLeave: () => void
    onTouchEnd: () => void
  }
}

const VolumePanelView: FC<IVolumePanelProps> = ({ rows, handlers }) => (
  <div className={styles.volume}>
    <span className={styles.volumeLabel}>Объём</span>
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={rows} syncId={SYNC_ID} margin={{ ...CHART_MARGIN, top: 2 }} accessibilityLayer={false} {...handlers}>
        <XAxis dataKey="day" scale="band" hide />
        <YAxis width={Y_AXIS_WIDTH} tick={false} axisLine={false} tickLine={false} domain={[0, 'auto']} />
        <Tooltip content={renderNothing} cursor={CURSOR} />
        <Bar dataKey="volume" isAnimationActive={false} legendType="none">
          {rows.map(row => (
            <Cell
              key={row.day}
              fill={row.up === false ? 'var(--chart-negative)' : 'var(--chart-positive)'}
              fillOpacity={0.5}
            />
          ))}
        </Bar>
      </ComposedChart>
    </ResponsiveContainer>
  </div>
)

export const VolumePanel = memo(VolumePanelView)
