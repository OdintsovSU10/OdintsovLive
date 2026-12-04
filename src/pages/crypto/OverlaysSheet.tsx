import type { FC } from 'react'
import { BottomSheet } from '../../components/ui/BottomSheet'
import type { IOverlayFlags } from './chartData'
import type { OverlayKey } from './useOverlays'
import styles from './OverlaysSheet.module.css'

const OVERLAYS: { key: OverlayKey; label: string }[] = [
  { key: 'analogs', label: 'Аналоги' },
  { key: 'sma50', label: 'SMA 50' },
  { key: 'sma200', label: 'SMA 200' },
  { key: 'log', label: 'Логарифмическая шкала' }
]

interface IOverlaysSheetProps {
  overlays: IOverlayFlags
  onToggle: (key: OverlayKey) => void
  onClose: () => void
}

export const OverlaysSheet: FC<IOverlaysSheetProps> = ({ overlays, onToggle, onClose }) => (
  <BottomSheet title="Наложения" onClose={onClose}>
    <ul className={styles.list}>
      {OVERLAYS.map(({ key, label }) => (
        <li key={key}>
          <button
            type="button"
            role="switch"
            aria-checked={overlays[key]}
            className={styles.row}
            onClick={() => onToggle(key)}
          >
            <span>{label}</span>
            <span className={`${styles.switch} ${overlays[key] ? styles.switchOn : ''}`} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  </BottomSheet>
)
