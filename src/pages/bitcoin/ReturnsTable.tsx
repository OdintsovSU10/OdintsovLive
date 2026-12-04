import type { FC } from 'react'
import type { IAnalytics, IDayReturn } from './analytics'
import { formatDayShort, formatPercent, formatRatio, formatShare } from './format'
import styles from './tables.module.css'

interface IReturnsTableProps {
  analytics: IAnalytics
}

const dayReturn = ({ change, day }: IDayReturn) => (
  <>
    <span className={change >= 0 ? styles.positive : styles.negative}>{formatPercent(change)}</span>
    {' · '}
    {formatDayShort(day)}
  </>
)

export const ReturnsTable: FC<IReturnsTableProps> = ({ analytics: { returns, volume } }) => (
  <section className={styles.panel} aria-label="Доходности">
    <h2 className={styles.title}>Доходности (90 дней)</h2>
    <table className={styles.table}>
      <tbody>
        <tr>
          <th scope="row">Дней роста</th>
          <td>{returns ? formatShare(returns.upShare) : '—'}</td>
        </tr>
        <tr>
          <th scope="row">Лучший день</th>
          <td>{returns ? dayReturn(returns.best) : '—'}</td>
        </tr>
        <tr>
          <th scope="row">Худший день</th>
          <td>{returns ? dayReturn(returns.worst) : '—'}</td>
        </tr>
        <tr>
          <th scope="row">Объём сегодня к ср. 30 д</th>
          <td>{volume ? formatRatio(volume.ratio) : '—'}</td>
        </tr>
      </tbody>
    </table>
  </section>
)
