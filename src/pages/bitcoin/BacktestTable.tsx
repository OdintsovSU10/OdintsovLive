import type { FC } from 'react'
import { BACKTEST_WINDOW_DAYS, type IHorizonRow } from './forecast'
import { formatShare } from './format'
import styles from './tables.module.css'

interface IBacktestTableProps {
  rows: IHorizonRow[]
  activeHorizon: number
}

const TARGET_50 = 0.5
const TARGET_90 = 0.9
/** Отклонение покрытия от цели, после которого значение подсвечивается (15 п.п.) */
const COVERAGE_TOLERANCE = 0.15

const coverageClass = (value: number, target: number) =>
  Math.abs(value - target) > COVERAGE_TOLERANCE ? styles.bad : undefined

export const BacktestTable: FC<IBacktestTableProps> = ({ rows, activeHorizon }) => (
  <section className={styles.panel} aria-label="Проверка модели">
    <h2 className={styles.title}>Проверка модели ({BACKTEST_WINDOW_DAYS} дней)</h2>
    <div className={styles.scroll}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Горизонт</th>
            <th scope="col">Ср. изменение</th>
            <th scope="col">В 50%</th>
            <th scope="col">В 90%</th>
            <th scope="col">N</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ horizon, result }) => (
            <tr key={horizon} className={horizon === activeHorizon ? styles.active : undefined}>
              <th scope="row">{horizon} дн.</th>
              {result ? (
                <>
                  <td>{formatShare(result.meanMove)}</td>
                  <td className={coverageClass(result.coverage50, TARGET_50)}>{formatShare(result.coverage50)}</td>
                  <td className={coverageClass(result.coverage90, TARGET_90)}>{formatShare(result.coverage90)}</td>
                  <td>{result.samples}</td>
                </>
              ) : (
                <td colSpan={4}>нет данных</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <p className={styles.muted}>В полосу 90% должно попадать ≈90% фактов, 50% — ≈50%.</p>
  </section>
)
