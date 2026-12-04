import type { FC } from 'react'
import type { IHorizonRow } from './forecast'
import { formatNumber, formatPercent, formatThousandsRange } from './format'
import styles from './tables.module.css'

interface IForecastTableProps {
  rows: IHorizonRow[]
  /** Цена, от которой строится прогноз (последняя дневная точка) */
  basePrice: number
  /** Горизонт, выбранный шириной окна графика — подсвечивается */
  activeHorizon: number
}

export const ForecastTable: FC<IForecastTableProps> = ({ rows, basePrice, activeHorizon }) => (
  <section className={styles.panel} aria-label="Прогноз">
    <h2 className={styles.title}>Прогноз</h2>
    <div className={styles.scroll}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Горизонт</th>
            <th scope="col">Медиана, $</th>
            <th scope="col">Δ%</th>
            <th scope="col" className={styles.optional}>50%, тыс. $</th>
            <th scope="col">90%, тыс. $</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ horizon, end }) => (
            <tr key={horizon} className={horizon === activeHorizon ? styles.active : undefined}>
              <th scope="row">{horizon} дн.</th>
              {end ? (
                <>
                  <td>{formatNumber(end.median)}</td>
                  <td className={end.median >= basePrice ? styles.positive : styles.negative}>
                    {formatPercent(end.median / basePrice - 1)}
                  </td>
                  <td className={styles.optional}>{formatThousandsRange(end.lower50, end.upper50)}</td>
                  <td>{formatThousandsRange(end.lower90, end.upper90)}</td>
                </>
              ) : (
                <td colSpan={4}>нет данных</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </section>
)
