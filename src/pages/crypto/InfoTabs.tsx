import { useState, type FC } from 'react'
import { SegmentedControl, type SegmentOption } from '../../components/ui/SegmentedControl'
import { BacktestTable } from './BacktestTable'
import { CheckToggle } from './CheckToggle'
import { ForecastTable } from './ForecastTable'
import { MetricsGrid } from './MetricsGrid'
import { ReturnsTable } from './ReturnsTable'
import type { IAnalytics } from './analytics'
import type { IHorizonRow, PricePoint } from './forecast'
import { readJson, writeJson } from './storage'
import styles from './InfoTabs.module.css'

type TabKey = 'metrics' | 'forecast' | 'check' | 'returns'

const TAB_KEY = 'crypto-tab-v1'

const TAB_LABELS: Record<TabKey, string> = {
  metrics: 'Метрики',
  forecast: 'Прогноз',
  check: 'Проверка',
  returns: 'Доходности'
}

const DESKTOP_TABS: TabKey[] = ['forecast', 'check', 'returns']
const MOBILE_TABS: TabKey[] = ['metrics', ...DESKTOP_TABS]

const isTab = (value: unknown): value is TabKey => typeof value === 'string' && value in TAB_LABELS

interface IInfoTabsProps {
  /** Телефон: метрики лежат во вкладке, а не в верхней ленте */
  withMetrics: boolean
  points: PricePoint[]
  analytics: IAnalytics
  horizonRows: IHorizonRow[]
  horizon: number
  basePrice: number
  /** Дата прошлого прогноза; null — истории не хватает */
  checkDate: string | null
  checkEnabled: boolean
  onToggleCheck: () => void
}

export const InfoTabs: FC<IInfoTabsProps> = ({
  withMetrics,
  points,
  analytics,
  horizonRows,
  horizon,
  basePrice,
  checkDate,
  checkEnabled,
  onToggleCheck
}) => {
  const [stored, setStored] = useState<TabKey>(() => {
    const value = readJson(TAB_KEY)
    return isTab(value) ? value : 'forecast'
  })

  const tabs = withMetrics ? MOBILE_TABS : DESKTOP_TABS
  const tab = tabs.includes(stored) ? stored : 'forecast'
  const options: SegmentOption<TabKey>[] = tabs.map(value => ({ value, label: TAB_LABELS[value] }))

  const handleChange = (next: TabKey) => {
    setStored(next)
    writeJson(TAB_KEY, next)
  }

  return (
    <aside className={styles.tabs} aria-label="Прогноз и статистика">
      <SegmentedControl options={options} value={tab} onChange={handleChange} ariaLabel="Раздел" size="sm" stretch />
      <div className={styles.content}>
        {tab === 'metrics' && (
          <div className={styles.metrics}>
            <MetricsGrid points={points} analytics={analytics} />
          </div>
        )}
        {tab === 'forecast' && (
          <>
            <ForecastTable rows={horizonRows} basePrice={basePrice} activeHorizon={horizon} />
            {checkDate && <CheckToggle enabled={checkEnabled} date={checkDate} onToggle={onToggleCheck} />}
            <p className={styles.note}>
              Случайное блуждание с трендом: тренд — половина годового, разброс по волатильности за 90 дней, но не ниже
              годовой. Объём — CoinGecko, сутки по UTC. Не инвестиционная рекомендация.
            </p>
          </>
        )}
        {tab === 'check' && <BacktestTable rows={horizonRows} activeHorizon={horizon} />}
        {tab === 'returns' && <ReturnsTable analytics={analytics} />}
      </div>
    </aside>
  )
}
