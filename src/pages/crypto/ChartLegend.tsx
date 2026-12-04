import type { FC } from 'react'
import type { IOverlayFlags } from './chartData'
import styles from './charts.module.css'

interface IChartLegendProps {
  /** Режим свечей: линии «Курс» нет */
  candles: boolean
  overlays: IOverlayFlags
  showForecast: boolean
  /** Линия «По аналогам» есть на графике */
  showAnalogs: boolean
  /** Дата начала прошлого прогноза; null — проверка выключена */
  checkLabel: string | null
}

export const ChartLegend: FC<IChartLegendProps> = ({ candles, overlays, showForecast, showAnalogs, checkLabel }) => (
  <ul className={styles.legend} aria-label="Обозначения графика">
    {!candles && (
      <li className={styles.legendItem}>
        <span className={styles.swatch} />
        Курс
      </li>
    )}
    {overlays.sma50 && (
      <li className={styles.legendItem}>
        <span className={`${styles.swatch} ${styles.swatchSma50}`} />
        SMA 50
      </li>
    )}
    {overlays.sma200 && (
      <li className={styles.legendItem}>
        <span className={`${styles.swatch} ${styles.swatchSma200}`} />
        SMA 200
      </li>
    )}
    {showForecast && (
      <>
        {showAnalogs && (
          <li className={styles.legendItem}>
            <span className={`${styles.swatch} ${styles.swatchAnalog}`} />
            По аналогам
          </li>
        )}
        <li className={styles.legendItem}>
          <span className={`${styles.swatch} ${styles.swatchMedian}`} />
          Тренд
        </li>
        <li className={styles.legendItem}>
          <span className={`${styles.swatch} ${styles.swatchBand} ${styles.swatchBand50}`} />
          50%
        </li>
        <li className={styles.legendItem}>
          <span className={`${styles.swatch} ${styles.swatchBand} ${styles.swatchBand90}`} />
          90%
        </li>
      </>
    )}
    {checkLabel && (
      <li className={styles.legendItem}>
        <span className={`${styles.swatch} ${styles.swatchCheck}`} />
        Прогноз от {checkLabel}
      </li>
    )}
  </ul>
)
