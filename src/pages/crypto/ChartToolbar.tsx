import type { FC } from 'react'
import { ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react'
import { SegmentedControl, type SegmentOption } from '../../components/ui/SegmentedControl'
import { PERIOD_DAYS, periodForWindow, type IOverlayFlags } from './chartData'
import type { Period } from './forecast'
import { ModeToggle } from './ModeToggle'
import type { OverlayKey } from './useOverlays'
import styles from './ChartToolbar.module.css'

export type ChartMode = 'line' | 'candles'

type PeriodValue = Period | 'custom'

/** 'custom' в списке кнопок нет — при ширине окна между кнопками ни одна не выделена */
const PERIOD_OPTIONS: SegmentOption<PeriodValue>[] = [
  { value: '7d', label: '7д' },
  { value: '30d', label: '30д' },
  { value: '90d', label: '90д' },
  { value: '365d', label: 'Год' }
]

const OVERLAY_CHIPS: { key: OverlayKey; label: string }[] = [
  { key: 'analogs', label: 'Аналоги' },
  { key: 'sma50', label: 'SMA 50' },
  { key: 'sma200', label: 'SMA 200' },
  { key: 'log', label: 'Лог.' }
]

interface IChartToolbarProps {
  /** Телефон: стрелок и чипов нет, наложения — в шторке */
  compact: boolean
  windowDays: number
  dataLength: number
  mode: ChartMode
  candlesAvailable: boolean
  overlays: IOverlayFlags
  canEarlier: boolean
  canLater: boolean
  onWindowChange: (days: number) => void
  onModeChange: (mode: ChartMode) => void
  onToggleOverlay: (key: OverlayKey) => void
  onOpenOverlays: () => void
  onEarlier: () => void
  onLater: () => void
}

/** Одна строка: период, листание, тип графика, наложения */
export const ChartToolbar: FC<IChartToolbarProps> = ({
  compact,
  windowDays,
  dataLength,
  mode,
  candlesAvailable,
  overlays,
  canEarlier,
  canLater,
  onWindowChange,
  onModeChange,
  onToggleOverlay,
  onOpenOverlays,
  onEarlier,
  onLater
}) => (
  <div className={styles.toolbar}>
    <div className={styles.period}>
      <SegmentedControl<PeriodValue>
        options={PERIOD_OPTIONS}
        value={periodForWindow(windowDays, dataLength)}
        onChange={value => value !== 'custom' && onWindowChange(PERIOD_DAYS[value])}
        ariaLabel="Период графика"
        size="sm"
      />
    </div>

    {!compact && (
      <div className={styles.pan}>
        <button type="button" className={styles.iconButton} onClick={onEarlier} disabled={!canEarlier} aria-label="Показать более ранний период">
          <ChevronLeft size={18} />
        </button>
        <button type="button" className={styles.iconButton} onClick={onLater} disabled={!canLater} aria-label="Показать более поздний период">
          <ChevronRight size={18} />
        </button>
      </div>
    )}

    <ModeToggle mode={mode} candlesAvailable={candlesAvailable} onChange={onModeChange} />

    {compact ? (
      <button type="button" className={styles.iconButton} onClick={onOpenOverlays} aria-label="Наложения графика">
        <SlidersHorizontal size={18} />
      </button>
    ) : (
      <div className={styles.chips} role="group" aria-label="Наложения графика">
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
    )}
  </div>
)
