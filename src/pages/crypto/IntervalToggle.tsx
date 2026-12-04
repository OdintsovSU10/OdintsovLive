import type { FC } from 'react'
import { SegmentedControl, type SegmentOption } from '../../components/ui/SegmentedControl'
import { INTERVALS, INTERVAL_CONFIG, type Interval } from './intervals'

const NO_INTRADAY_TITLE = 'Нет внутридневных данных для этой монеты'

interface IIntervalToggleProps {
  interval: Interval
  /** У монеты нет свечей Binance: 1ч и 5м недоступны */
  intradayBlocked: boolean
  onChange: (interval: Interval) => void
  stretch?: boolean
}

/** Интервал свечей: 1д | 1ч | 5м */
export const IntervalToggle: FC<IIntervalToggleProps> = ({ interval, intradayBlocked, onChange, stretch = false }) => {
  const options: SegmentOption<Interval>[] = INTERVALS.map(value => {
    const blocked = intradayBlocked && value !== '1d'
    return {
      value,
      label: INTERVAL_CONFIG[value].label,
      disabled: blocked,
      title: blocked ? NO_INTRADAY_TITLE : undefined
    }
  })

  return <SegmentedControl options={options} value={interval} onChange={onChange} ariaLabel="Интервал свечей" size="sm" stretch={stretch} />
}
