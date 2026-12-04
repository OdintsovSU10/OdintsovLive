import type { FC } from 'react'
import type { IAnalytics } from './analytics'
import { changeOverDays } from './chartData'
import type { PricePoint } from './forecast'
import { formatPercent, formatShare } from './format'
import styles from './MetricsGrid.module.css'

interface IMetricsGridProps {
  points: PricePoint[]
  analytics: IAnalytics
}

interface IMetric {
  label: string
  /** null — данных нет, показываем «—» */
  value: number | null
  /** Со знаком и цветом (изменение) или без (волатильность) */
  signed: boolean
}

const buildMetrics = (points: PricePoint[], analytics: IAnalytics): IMetric[] => [
  { label: '7 д', value: changeOverDays(points, 7), signed: true },
  { label: '30 д', value: changeOverDays(points, 30), signed: true },
  { label: '90 д', value: changeOverDays(points, 90), signed: true },
  { label: 'Год', value: changeOverDays(points, 365), signed: true },
  { label: 'Волат. 30 д', value: analytics.vol30, signed: false },
  { label: 'Волат. 90 д', value: analytics.vol90, signed: false },
  { label: 'От SMA 50', value: analytics.distanceSma50, signed: true },
  { label: 'От SMA 200', value: analytics.distanceSma200, signed: true },
  { label: 'Просадка от макс. года', value: analytics.drawdownFromHigh, signed: true },
  { label: 'Макс. просадка года', value: analytics.maxDrawdown, signed: true }
]

const toneClass = (metric: IMetric): string => {
  if (!metric.signed || metric.value === null || metric.value === 0) return ''
  return metric.value > 0 ? styles.positive : styles.negative
}

export const MetricsGrid: FC<IMetricsGridProps> = ({ points, analytics }) => (
  <div className={styles.wrap}>
    <dl className={styles.grid} aria-label="Ключевые показатели">
      {buildMetrics(points, analytics).map(metric => (
        <div key={metric.label} className={styles.cell}>
          <dt className={styles.label}>{metric.label}</dt>
          <dd className={`${styles.value} ${toneClass(metric)}`}>
            {metric.value === null ? '—' : metric.signed ? formatPercent(metric.value) : formatShare(metric.value)}
          </dd>
        </div>
      ))}
    </dl>
  </div>
)
