import type { FC } from 'react'
import { ChartCandlestick, ChartLine } from 'lucide-react'
import type { ChartMode } from './ChartToolbar'
import styles from './ChartToolbar.module.css'

interface IModeToggleProps {
  mode: ChartMode
  candlesAvailable: boolean
  onChange: (mode: ChartMode) => void
}

const NO_CANDLES_TITLE = 'Нет свечей для этой монеты'

export const ModeToggle: FC<IModeToggleProps> = ({ mode, candlesAvailable, onChange }) => (
  <div className={styles.mode} role="group" aria-label="Тип графика">
    <button
      type="button"
      className={`${styles.modeButton} ${mode === 'line' ? styles.modeOn : ''}`}
      aria-pressed={mode === 'line'}
      aria-label="Линия"
      title="Линия"
      onClick={() => onChange('line')}
    >
      <ChartLine size={18} />
    </button>
    <button
      type="button"
      className={`${styles.modeButton} ${mode === 'candles' ? styles.modeOn : ''}`}
      aria-pressed={mode === 'candles'}
      aria-label="Свечи"
      title={candlesAvailable ? 'Свечи' : NO_CANDLES_TITLE}
      disabled={!candlesAvailable}
      onClick={() => onChange('candles')}
    >
      <ChartCandlestick size={18} />
    </button>
  </div>
)
