import type { FC } from 'react'
import { ChevronLeft, ChevronRight, Ruler, SlidersHorizontal } from 'lucide-react'
import { SegmentedControl, type SegmentOption } from '../../components/ui/SegmentedControl'
import { periodForWindow, type IOverlayFlags } from './chartData'
import { IntervalToggle } from './IntervalToggle'
import { WINDOW_OPTIONS, type Interval } from './intervals'
import { ModeToggle } from './ModeToggle'
import type { OverlayKey } from './useOverlays'
import styles from './ChartToolbar.module.css'

export type ChartMode = 'line' | 'candles'

const OVERLAY_CHIPS: { key: OverlayKey; label: string }[] = [
  { key: 'analogs', label: 'Аналоги' },
  { key: 'sma50', label: 'SMA 50' },
  { key: 'sma200', label: 'SMA 200' },
  { key: 'log', label: 'Лог.' }
]

/** Значение «между кнопками»: ни одна кнопка периода не выделена */
const CUSTOM_PERIOD = 'custom'

interface IChartToolbarProps {
  /** Телефон: стрелок, чипов, интервала и линейки нет — они в шторке «Наложения» */
  compact: boolean
  interval: Interval
  intradayBlocked: boolean
  windowBars: number
  dataLength: number
  mode: ChartMode
  candlesAvailable: boolean
  overlays: IOverlayFlags
  canEarlier: boolean
  canLater: boolean
  rulerOn: boolean
  onWindowChange: (bars: number) => void
  onIntervalChange: (interval: Interval) => void
  onModeChange: (mode: ChartMode) => void
  onToggleOverlay: (key: OverlayKey) => void
  onToggleRuler: () => void
  onOpenOverlays: () => void
  onEarlier: () => void
  onLater: () => void
}

/** Период, листание, интервал, тип графика, линейка, наложения; на узком десктопе чипы наложений переходят во вторую строку */
export const ChartToolbar: FC<IChartToolbarProps> = ({
  compact,
  interval,
  intradayBlocked,
  windowBars,
  dataLength,
  mode,
  candlesAvailable,
  overlays,
  canEarlier,
  canLater,
  rulerOn,
  onWindowChange,
  onIntervalChange,
  onModeChange,
  onToggleOverlay,
  onToggleRuler,
  onOpenOverlays,
  onEarlier,
  onLater
}) => {
  const periodOptions: SegmentOption<string>[] = WINDOW_OPTIONS[interval].map(({ label, bars }) => ({
    value: String(bars),
    label
  }))
  const period = periodForWindow(windowBars, dataLength, interval)

  return (
    <div className={styles.toolbar}>
      <div className={styles.period}>
        <SegmentedControl<string>
          options={periodOptions}
          value={period === null ? CUSTOM_PERIOD : String(period)}
          onChange={value => value !== CUSTOM_PERIOD && onWindowChange(Number(value))}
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

      {!compact && <IntervalToggle interval={interval} intradayBlocked={intradayBlocked} onChange={onIntervalChange} />}

      <ModeToggle mode={mode} candlesAvailable={candlesAvailable} onChange={onModeChange} />

      {compact ? (
        <button type="button" className={styles.iconButton} onClick={onOpenOverlays} aria-label="Наложения графика">
          <SlidersHorizontal size={18} />
        </button>
      ) : (
        <>
          <button
            type="button"
            className={`${styles.iconButton} ${rulerOn ? styles.iconButtonOn : ''}`}
            aria-pressed={rulerOn}
            aria-label="Линейка"
            title="Линейка (Shift + перетаскивание)"
            onClick={onToggleRuler}
          >
            <Ruler size={18} />
          </button>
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
        </>
      )}
    </div>
  )
}
