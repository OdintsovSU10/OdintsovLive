import type { FC } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { SegmentedControl, type SegmentOption } from '../../components/ui/SegmentedControl'
import { PERIOD_DAYS, periodForWindow } from './chartData'
import type { Period } from './forecast'
import { formatDayShort } from './format'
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

interface IChartToolbarProps {
  windowDays: number
  dataLength: number
  mode: ChartMode
  range: [string, string] | null
  canEarlier: boolean
  canLater: boolean
  showReset: boolean
  onWindowChange: (days: number) => void
  onModeChange: (mode: ChartMode) => void
  onEarlier: () => void
  onLater: () => void
  onReset: () => void
}

export const ChartToolbar: FC<IChartToolbarProps> = ({
  windowDays,
  dataLength,
  mode,
  range,
  canEarlier,
  canLater,
  showReset,
  onWindowChange,
  onModeChange,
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
  </>
)
