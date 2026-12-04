import type { FC } from 'react'
import { ANALOG_BACKTEST_DAYS, type IAnalogBacktest, type IAnalogRow } from './analogs'
import { BACKTEST_WINDOW_DAYS, type IHorizonRow } from './forecast'
import { formatShare } from './format'
import styles from './tables.module.css'

interface IBacktestTableProps {
  rows: IHorizonRow[]
  analogRows: IAnalogRow[]
  activeHorizon: number
}

const TARGET_50 = 0.5
const TARGET_90 = 0.9
/** Отклонение покрытия от цели, после которого значение подсвечивается (15 п.п.) */
const COVERAGE_TOLERANCE = 0.15

const coverageClass = (value: number, target: number) =>
  Math.abs(value - target) > COVERAGE_TOLERANCE ? styles.bad : undefined

const COMPARE_HORIZON = 30
const WORSE_TEXT =
  'Аналоги на истории не точнее прогноза „без изменений“ — смотрите как сценарий, не как точный прогноз.'

/** Подпись под таблицей аналогов: хуже наивного в среднем по горизонтам — предупреждение, иначе выигрыш в п.п. */
const analogVerdict = (checks: { horizon: number; check: IAnalogBacktest }[]): string | null => {
  if (checks.length === 0) return null

  const gains = checks.map(({ horizon, check }) => ({ horizon, gain: (check.mapeNaive - check.mapeAnalog) * 100 }))
  const average = gains.reduce((sum, item) => sum + item.gain, 0) / gains.length
  if (average <= 0) return WORSE_TEXT

  const preferred = gains.find(item => item.horizon === COMPARE_HORIZON && item.gain > 0)
  const best = preferred ?? gains.reduce((top, item) => (item.gain > top.gain ? item : top))
  return `Аналоги точнее прогноза „без изменений“ на ${best.gain.toFixed(1).replace('.', ',')} п.п. (H=${best.horizon}).`
}

export const BacktestTable: FC<IBacktestTableProps> = ({ rows, analogRows, activeHorizon }) => {
  const checks = analogRows.flatMap(({ horizon, check }) => (check ? [{ horizon, check }] : []))
  const verdict = analogVerdict(checks)

  return (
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

      <h3 className={styles.title}>Аналоги ({ANALOG_BACKTEST_DAYS} дней)</h3>
      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Горизонт</th>
              <th scope="col">Ошибка аналогов</th>
              <th scope="col">Без изменений</th>
              <th scope="col">Направление угадано</th>
              <th scope="col">N</th>
            </tr>
          </thead>
          <tbody>
            {analogRows.map(({ horizon, check }) => (
              <tr key={horizon} className={horizon === activeHorizon ? styles.active : undefined}>
                <th scope="row">{horizon} дн.</th>
                {check ? (
                  <>
                    <td className={check.mapeAnalog <= check.mapeNaive ? styles.positive : styles.negative}>
                      {formatShare(check.mapeAnalog)}
                    </td>
                    <td>{formatShare(check.mapeNaive)}</td>
                    <td>{formatShare(check.hitRate)}</td>
                    <td>{check.samples}</td>
                  </>
                ) : (
                  <td colSpan={4}>нет данных</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {verdict && <p className={styles.muted}>{verdict}</p>}
    </section>
  )
}
