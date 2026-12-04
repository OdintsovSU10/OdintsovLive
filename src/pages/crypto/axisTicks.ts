import { INTERVAL_CONFIG, keyToMs, type Interval } from './intervals'

/** Шаги подписей оси X внутридневных графиков, минуты; дальше — полночь, прореженная до нужного числа */
const STEPS_MIN = [5, 15, 30, 60, 120, 180, 360, 720, 1440]
const MINUTES_IN_DAY = 1440
/** Подписей на оси X не больше стольких: подпись 1ч («4 дек. 14:00») шире, чем 5м («14:35») */
const MAX_TICKS: Record<Exclude<Interval, '1d'>, number> = { '1h': 4, '5m': 6 }

const minutesOfDay = (key: string) => {
  const date = new Date(keyToMs(key))
  return date.getHours() * 60 + date.getMinutes()
}

/**
 * Подписи оси X внутридневного графика: круглое местное время (каждые 15 мин, 3 часа, полночь…),
 * шаг — наименьший, при котором их не больше MAX_TICKS. На дневном графике подписи выбирает recharts (undefined).
 */
export const intradayTicks = (keys: string[], interval: Interval): string[] | undefined => {
  if (interval === '1d' || keys.length === 0) return undefined

  const maxTicks = MAX_TICKS[interval]
  const spanMin = (keys.length * INTERVAL_CONFIG[interval].stepMs) / 60000
  const stepMin = STEPS_MIN.find(step => spanMin / step <= maxTicks) ?? MINUTES_IN_DAY
  const aligned = keys.filter(key => minutesOfDay(key) % stepMin === 0)
  const thin = Math.max(1, Math.ceil(aligned.length / maxTicks))
  return aligned.filter((_, index) => index % thin === 0)
}
