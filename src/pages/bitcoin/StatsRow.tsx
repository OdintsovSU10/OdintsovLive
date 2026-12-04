import type { FC } from 'react'
import { changeOverDays } from './chartData'
import type { PricePoint } from './forecast'
import { formatPercent } from './format'
import styles from './StatsRow.module.css'

interface IStatsRowProps {
  points: PricePoint[]
}

const STATS: { label: string; days: number }[] = [
  { label: '7 дней', days: 7 },
  { label: '30 дней', days: 30 },
  { label: '90 дней', days: 90 },
  { label: 'Год', days: 365 }
]

export const StatsRow: FC<IStatsRowProps> = ({ points }) => (
  <section className={styles.stats} aria-label="Изменение цены">
    {STATS.map(({ label, days }) => {
      const change = changeOverDays(points, days)
      return (
        <div key={days} className={styles.stat}>
          <span className={styles.label}>{label}</span>
          <span className={`${styles.value} ${change >= 0 ? styles.positive : styles.negative}`}>
            {formatPercent(change)}
          </span>
        </div>
      )
    })}
  </section>
)
