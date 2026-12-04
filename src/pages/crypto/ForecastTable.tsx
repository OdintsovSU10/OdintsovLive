import type { FC } from 'react'
import type { IHorizonRow } from './forecast'
import { formatPercent, formatPlain, formatPriceRange, priceRangeUnit } from './format'
import styles from './tables.module.css'

interface IForecastTableProps {
  rows: IHorizonRow[]
  /** Цена, от которой строится прогноз (последняя дневная точка) */
  basePrice: number
  /** Горизонт, выбранный шириной окна графика — подсвечивается */
  activeHorizon: number
}

export const ForecastTable: FC<IForecastTableProps> = ({ rows, basePrice, activeHorizon }) => {
  const unit = priceRangeUnit(basePrice)
  // Дешёвые монеты: диапазоны длинные («0,05153–0,05808»), колонку 50% прячем при большей ширине
  const optional = basePrice < 1 ? styles.optionalWide : styles.optional

  return (
    <section className={styles.panel} aria-label="Прогноз">
      <h2 className={styles.title}>Прогноз</h2>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Горизонт</th>
              <th scope="col">Медиана, $</th>
              <th scope="col">Δ%</th>
              <th scope="col" className={optional}>50%, {unit}</th>
              <th scope="col">90%, {unit}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ horizon, end }) => (
              <tr key={horizon} className={horizon === activeHorizon ? styles.active : undefined}>
                <th scope="row">{horizon} дн.</th>
                {end ? (
                  <>
                    <td>{formatPlain(end.median)}</td>
                    <td className={end.median >= basePrice ? styles.positive : styles.negative}>
                      {formatPercent(end.median / basePrice - 1)}
                    </td>
                    <td className={optional}>{formatPriceRange(end.lower50, end.upper50, basePrice)}</td>
                    <td>{formatPriceRange(end.lower90, end.upper90, basePrice)}</td>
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
}
