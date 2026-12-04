import type { FC } from 'react'
import { priceFromLog, type IAnalogRow } from './analogs'
import type { IHorizonRow } from './forecast'
import { formatPercent, formatPlain, formatPriceRange, priceRangeUnit } from './format'
import styles from './tables.module.css'

interface IForecastTableProps {
  rows: IHorizonRow[]
  analogRows: IAnalogRow[]
  /** Цена, от которой строится прогноз (последняя дневная точка) */
  basePrice: number
  /** Горизонт, выбранный шириной окна графика — подсвечивается */
  activeHorizon: number
}

const toneClass = (change: number) => (change >= 0 ? styles.positive : styles.negative)

export const ForecastTable: FC<IForecastTableProps> = ({ rows, analogRows, basePrice, activeHorizon }) => {
  const unit = priceRangeUnit(basePrice)

  return (
    <section className={styles.panel} aria-label="Прогноз">
      <h2 className={styles.title}>Прогноз</h2>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Горизонт</th>
              <th scope="col">Аналоги, $</th>
              <th scope="col">Δ%</th>
              <th scope="col" className={styles.optionalTrend}>Тренд, $</th>
              <th scope="col" className={styles.optionalTrend}>Δ%</th>
              <th scope="col" className={styles.optionalWide}>50%, {unit}</th>
              <th scope="col">90%, {unit}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ horizon, end }) => {
              const analog = analogRows.find(row => row.horizon === horizon)?.forecast
              const analogPrice = analog ? priceFromLog(basePrice, analog.logMedian[horizon - 1]) : null

              return (
                <tr key={horizon} className={horizon === activeHorizon ? styles.active : undefined}>
                  <th scope="row">{horizon} дн.</th>
                  <td>{analogPrice === null ? '—' : formatPlain(analogPrice)}</td>
                  <td className={analogPrice === null ? undefined : toneClass(analogPrice - basePrice)}>
                    {analogPrice === null ? '—' : formatPercent(analogPrice / basePrice - 1)}
                  </td>
                  <td className={styles.optionalTrend}>{end ? formatPlain(end.median) : '—'}</td>
                  <td className={`${styles.optionalTrend} ${end ? toneClass(end.median - basePrice) : ''}`}>
                    {end ? formatPercent(end.median / basePrice - 1) : '—'}
                  </td>
                  <td className={styles.optionalWide}>
                    {end ? formatPriceRange(end.lower50, end.upper50, basePrice) : '—'}
                  </td>
                  <td>{end ? formatPriceRange(end.lower90, end.upper90, basePrice) : '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
