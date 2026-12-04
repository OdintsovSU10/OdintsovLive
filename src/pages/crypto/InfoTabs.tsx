import { useState, type FC } from 'react'
import { SegmentedControl, type SegmentOption } from '../../components/ui/SegmentedControl'
import { BacktestTable } from './BacktestTable'
import { CheckToggle } from './CheckToggle'
import { ForecastTable } from './ForecastTable'
import { MetricsGrid } from './MetricsGrid'
import { ReturnsTable } from './ReturnsTable'
import type { IAnalogRow } from './analogs'
import type { IAnalytics } from './analytics'
import type { IHorizonRow, PricePoint } from './forecast'
import { dayKey, formatDayYear } from './format'
import type { Interval } from './intervals'
import { readJson, writeJson } from './storage'
import styles from './InfoTabs.module.css'

type TabKey = 'metrics' | 'forecast' | 'check' | 'returns'

/** Сколько ближайших аналогов называем по датам */
const SIMILAR_SHOWN = 3

const TAB_KEY = 'crypto-tab-v1'

const TAB_LABELS: Record<TabKey, string> = {
  metrics: 'Метрики',
  forecast: 'Прогноз',
  check: 'Проверка',
  returns: 'Доходности'
}

/** На телефоне вкладок четыре — подпись «Прогноз» короткая, а что он по дням, сказано в заметке */
const FORECAST_LABEL_WIDE = 'Прогноз по дням'

const DESKTOP_TABS: TabKey[] = ['forecast', 'check', 'returns']
const MOBILE_TABS: TabKey[] = ['metrics', ...DESKTOP_TABS]

const isTab = (value: unknown): value is TabKey => typeof value === 'string' && value in TAB_LABELS

interface IInfoTabsProps {
  /** Телефон: метрики лежат во вкладке, а не в верхней ленте */
  withMetrics: boolean
  /** Интервал графика: вкладки всегда дневные, при другом интервале об этом сказано в заметке */
  interval: Interval
  points: PricePoint[]
  analytics: IAnalytics
  horizonRows: IHorizonRow[]
  analogRows: IAnalogRow[]
  horizon: number
  basePrice: number
  /** Дата прошлого прогноза; null — истории не хватает */
  checkDate: string | null
  checkEnabled: boolean
  onToggleCheck: () => void
}

export const InfoTabs: FC<IInfoTabsProps> = ({
  withMetrics,
  interval,
  points,
  analytics,
  horizonRows,
  analogRows,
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
  const options: SegmentOption<TabKey>[] = tabs.map(value => ({
    value,
    label: value === 'forecast' && !withMetrics ? FORECAST_LABEL_WIDE : TAB_LABELS[value]
  }))

  const similar = analogRows
    .find(row => row.horizon === horizon)
    ?.forecast?.starts.slice(0, SIMILAR_SHOWN)
    .map(start => formatDayYear(dayKey(start)))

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
            {(interval !== '1d' || withMetrics) && (
              <p className={styles.note}>
                {interval === '1d' ? 'Таблицы, метрики и проверка — по дням.' : 'Таблицы, метрики и проверка — по дням, от интервала графика не зависят.'}
              </p>
            )}
            {similar && similar.length > 0 && <p className={styles.note}>Похожие периоды: {similar.join(', ')}</p>}
            <ForecastTable rows={horizonRows} analogRows={analogRows} basePrice={basePrice} activeHorizon={horizon} />
            {checkDate && <CheckToggle enabled={checkEnabled} date={checkDate} onToggle={onToggleCheck} />}
            <p className={styles.note}>
              Тренд и полосы — случайное блуждание: тренд — половина годового, разброс по волатильности за 90 дней, но не
              ниже годовой. Аналоги — 7 самых похожих 30-дневных отрезков истории и что было после них. Объём — CoinGecko, сутки по UTC. Не инвестиционная рекомендация.
            </p>
          </>
        )}
        {tab === 'check' && <BacktestTable rows={horizonRows} analogRows={analogRows} activeHorizon={horizon} />}
        {tab === 'returns' && <ReturnsTable analytics={analytics} />}
      </div>
    </aside>
  )
}
