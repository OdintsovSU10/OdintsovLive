import type { FC } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { SegmentedControl, type SegmentOption } from '../../components/ui/SegmentedControl'
import { PERIOD_DAYS, periodForWindow, type IOverlayFlags } from './chartData'
import type { Period } from './forecast'
import { formatDayShort } from './format'
import type { OverlayKey } from './useOverlays'
import styles from './BitcoinPage.module.css'

export type ChartMode = 'line' | 'candles'

type PeriodValue = Period | 'custom'

/** 'custom' в списке кнопок нет — при ширине окна между кнопками ни одна не выделена */
const PERIOD_OPTIONS: SegmentOption<PeriodValue>[] = [
  { value: '7d', label: '7 дней' },
  { value: '30d', label: '30 дней' },
  { value: '90d', label: '90 дней' },
  { value: '365d', label: 'Год' }
]

const MODE_OPTIONS: SegmentOption<ChartMode>[] = [
  { value: 'line', label: 'Линия' },
  { value: 'candles', label: 'Свечи' }
]

const OVERLAY_CHIPS: { key: OverlayKey; label: string }[] = [
  { key: 'sma50', label: 'SMA 50' },
  { key: 'sma200', label: 'SMA 200' },
  { key: 'log', label: 'Лог. шкала' }
]

interface IChartToolbarProps {
  windowDays: number
  dataLength: number
  mode: ChartMode
  overlays: IOverlayFlags
  range: [string, string] | null
  canEarlier: boolean
  canLater: boolean
  showReset: boolean
  onWindowChange: (days: number) => void
  onModeChange: (mode: ChartMode) => void
  onToggleOverlay: (key: OverlayKey) => void
  onEarlier: () => void
  onLater: () => void
  onReset: () => void
}

export const ChartToolbar: FC<IChartToolbarProps> = ({
  windowDays,
  dataLength,
  mode,
  overlays,
  range,
  canEarlier,
  canLater,
  showReset,
  onWindowChange,
  onModeChange,
  onToggleOverlay,
  onEarlier,
  onLater,
  onReset
}) => (
  <>
    <div className={styles.controls}>
      <SegmentedControl<PeriodValue>
        options={PERIOD_OPTIONS}
        value={periodForWindow(windowDays, dataLength)}
        onChange={value => value !== 'custom' && onWindowChange(PERIOD_DAYS[value])}
        ariaLabel="Период графика"
        size="sm"
      />
    </div>

    <div className={styles.panRow}>
      <button
        type="button"
        className={styles.panButton}
        onClick={onEarlier}
        disabled={!canEarlier}
        aria-label="Показать более ранний период"
      >
        <ChevronLeft size={20} />
      </button>
      <button
        type="button"
        className={styles.panButton}
        onClick={onLater}
        disabled={!canLater}
        aria-label="Показать более поздний период"
      >
        <ChevronRight size={20} />
      </button>
      {range && <span className={styles.rangeLabel}>{formatDayShort(range[0])} — {formatDayShort(range[1])}</span>}
      {showReset && (
        <button type="button" className={styles.resetView} onClick={onReset}>
          К текущему
        </button>
      )}
      <div className={styles.modeSwitch}>
        <SegmentedControl options={MODE_OPTIONS} value={mode} onChange={onModeChange} ariaLabel="Тип графика" size="sm" />
      </div>
    </div>

    <div className={styles.overlays} role="group" aria-label="Наложения графика">
      {OVERLAY_CHIPS.map(({ key, label }) => (
        <button
          key={key}
          type="button"
          className={`${styles.chip} ${overlays[key] ? styles.chipOn : ''}`}
          aria-pressed={overlays[key]}
          onClick={() => onToggleOverlay(key)}
        >
          {label}
        </button>
      ))}
    </div>
  </>
)
