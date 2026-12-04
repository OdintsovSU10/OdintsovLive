import type { FC } from 'react'
import { BACKTEST_WINDOW_DAYS, type BacktestResult, type ForecastPoint } from './forecast'
import { formatPercent, formatShare, formatUsd } from './format'
import styles from './ForecastPanel.module.css'

interface IForecastPanelProps {
  horizonDays: number
  /** Цена, от которой строится прогноз (последняя дневная точка) */
  basePrice: number
  end: ForecastPoint | null
  result: BacktestResult | null
  checkEnabled: boolean
  /** Подпись даты прошлого прогноза; null — истории не хватает */
  checkDate: string | null
  onToggleCheck: () => void
}

export const ForecastPanel: FC<IForecastPanelProps> = ({
  horizonDays,
  basePrice,
  end,
  result,
  checkEnabled,
  checkDate,
  onToggleCheck
}) => {
  const spreadDown = end ? end.lower90 / basePrice - 1 : 0
  const spreadUp = end ? end.upper90 / basePrice - 1 : 0

  return (
    <section className={styles.panel} aria-label="Прогноз">
      <h2 className={styles.title}>Прогноз на {horizonDays} дней</h2>

      {end ? (
        <>
          <dl className={styles.list}>
            <div className={styles.item}>
              <dt>Медиана</dt>
              <dd>{formatUsd(end.median)} ({formatPercent(end.median / basePrice - 1)})</dd>
            </div>
            <div className={styles.item}>
              <dt>Вероятно (50%)</dt>
              <dd>{formatUsd(end.lower50)} — {formatUsd(end.upper50)}</dd>
            </div>
            <div className={styles.item}>
              <dt>Почти точно (90%)</dt>
              <dd>{formatUsd(end.lower90)} — {formatUsd(end.upper90)}</dd>
            </div>
            <div className={styles.item}>
              <dt>Разброс 90%</dt>
              <dd>{formatPercent(spreadDown)} … {formatPercent(spreadUp)}</dd>
            </div>
          </dl>
        </>
      ) : (
        <p className={styles.muted}>Для прогноза не хватает истории.</p>
      )}

      {result && (
        <div className={styles.check}>
          <h3 className={styles.subtitle}>Проверка на истории ({BACKTEST_WINDOW_DAYS} дней)</h3>
          <dl className={styles.list}>
            <div className={styles.item}>
              <dt>Обычно цена за {horizonDays} дн. менялась на</dt>
              <dd>{formatShare(result.meanMove)}</dd>
            </div>
            <div className={styles.item}>
              <dt>Факт в полосе 90%</dt>
              <dd>{formatShare(result.coverage90)}</dd>
            </div>
            <div className={styles.item}>
              <dt>Факт в полосе 50%</dt>
              <dd>{formatShare(result.coverage50)}</dd>
            </div>
          </dl>
          <p className={styles.muted}>Проверок: {result.samples}</p>
        </div>
      )}

      {checkDate && (
        <button
          type="button"
          className={`${styles.toggle} ${checkEnabled ? styles.toggleOn : ''}`}
          aria-pressed={checkEnabled}
          onClick={onToggleCheck}
        >
          Показать прогноз от {checkDate}
        </button>
      )}

      <p className={styles.note}>
        Случайное блуждание с трендом: тренд — половина годового, разброс по волатильности за 90 дней, но не ниже годовой. Не инвестиционная рекомендация.
      </p>
    </section>
  )
}
