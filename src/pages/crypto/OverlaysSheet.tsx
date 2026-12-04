import type { FC } from 'react'
import { BottomSheet } from '../../components/ui/BottomSheet'
import type { IOverlayFlags } from './chartData'
import { IntervalToggle } from './IntervalToggle'
import type { Interval } from './intervals'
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
  interval: Interval
  intradayBlocked: boolean
  rulerOn: boolean
  onToggle: (key: OverlayKey) => void
  onIntervalChange: (interval: Interval) => void
  /** Включить линейку: шторка закрывается, чтобы коснуться графика */
  onRuler: () => void
  onClose: () => void
}

export const OverlaysSheet: FC<IOverlaysSheetProps> = ({
  overlays,
  interval,
  intradayBlocked,
  rulerOn,
  onToggle,
  onIntervalChange,
  onRuler,
  onClose
}) => (
  <BottomSheet title="Наложения" onClose={onClose}>
    <div className={styles.group}>
      <span className={styles.groupLabel}>Интервал</span>
      <IntervalToggle interval={interval} intradayBlocked={intradayBlocked} onChange={onIntervalChange} stretch />
    </div>
    <ul className={styles.list}>
      <li>
        <button type="button" className={styles.row} aria-pressed={rulerOn} onClick={onRuler}>
          <span>Линейка</span>
          <span className={styles.rowHint}>{rulerOn ? 'включена' : 'два касания'}</span>
        </button>
      </li>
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
