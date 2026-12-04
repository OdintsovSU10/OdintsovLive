import type { FC } from 'react'
import styles from './tables.module.css'

interface ICheckToggleProps {
  enabled: boolean
  /** Дата прошлого прогноза, подпись кнопки */
  date: string
  onToggle: () => void
}

export const CheckToggle: FC<ICheckToggleProps> = ({ enabled, date, onToggle }) => (
  <button
    type="button"
    className={`${styles.toggle} ${enabled ? styles.toggleOn : ''}`}
    aria-pressed={enabled}
    onClick={onToggle}
  >
    Показать прогноз от {date}
  </button>
)
