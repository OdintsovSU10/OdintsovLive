import { INTERVAL_CONFIG, keyToMs, type Interval } from './intervals'

const shortDayFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const dayYearFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const weekdayFormatter = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', timeZone: 'UTC' })
const timeFormatter = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' })
const localDayFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' })
const compactFormatter = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 })

const currency = (options: Intl.NumberFormatOptions) =>
  new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'USD', ...options })

/** Цены адаптивно: от 1000 — без копеек, от 1 — два знака, меньше 1 — четыре значащие цифры */
const priceFormatters = {
  large: currency({ maximumFractionDigits: 0 }),
  medium: currency({ minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  small: currency({ maximumSignificantDigits: 4 })
}
const plainFormatters = {
  large: new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }),
  medium: new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  small: new Intl.NumberFormat('ru-RU', { maximumSignificantDigits: 4 })
}
const axisSmallFormatter = new Intl.NumberFormat('ru-RU', { maximumSignificantDigits: 3 })
const axisMediumFormatter = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })

const tier = (value: number): keyof typeof priceFormatters => {
  const abs = Math.abs(value)
  if (abs >= 1000) return 'large'
  return abs >= 1 ? 'medium' : 'small'
}

const THOUSANDS_FROM = 10_000

/** Ключ дня 'YYYY-MM-DD' (UTC) */
export const dayKey = (timestamp: number) => new Date(timestamp).toISOString().slice(0, 10)

const dayToDate = (day: string) => new Date(`${day}T00:00:00Z`)

/** «4 дек.» */
export const formatDayShort = (day: string) => shortDayFormatter.format(dayToDate(day))

/** «4 дек. 2026» (без «г.» из системного формата) */
export const formatDayYear = (day: string) =>
  dayYearFormatter
    .formatToParts(dayToDate(day))
    .filter(part => part.type === 'day' || part.type === 'month' || part.type === 'year')
    .map(part => part.value)
    .join(' ')

/** «4 дек. 2026, чт» */
export const formatDayWeekday = (day: string) => `${formatDayYear(day)}, ${weekdayFormatter.format(dayToDate(day))}`

/** «98 123 $», «66,49 $», «0,05519 $» */
export const formatPrice = (value: number) => priceFormatters[tier(value)].format(value)

/** То же без знака валюты — для таблиц и свечей */
export const formatPlain = (value: number) => plainFormatters[tier(value)].format(value)

const formatCompact = (value: number) => compactFormatter.format(value)

/** Подпись оси Y: коротко, влезает в 56 px */
export const formatAxisPrice = (value: number) => {
  const level = tier(value)
  if (level === 'large') return compactFormatter.format(value)
  return (level === 'medium' ? axisMediumFormatter : axisSmallFormatter).format(value)
}

/** Со знаком: «+1,2%»; digits — знаков после запятой */
export const formatPercent = (value: number, digits = 1) =>
  `${value > 0 ? '+' : ''}${(value * 100).toFixed(digits).replace('.', ',')}%`

/** Без знака: «12,3%» */
export const formatShare = (value: number) => `${(value * 100).toFixed(1).replace('.', ',')}%`

const oneDecimalFormatter = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** Тысячи с одним знаком: 46 412 → «46,4» */
const formatThousands = (value: number) => oneDecimalFormatter.format(value / 1000)

/** Диапазон цен: от 10 000 — в тысячах («46,4–55,8»), иначе обычными числами; scale — цена монеты */
export const formatPriceRange = (low: number, high: number, scale: number) =>
  scale >= THOUSANDS_FROM
    ? `${formatThousands(low)}–${formatThousands(high)}`
    : `${formatPlain(low)}–${formatPlain(high)}`

/** Единица диапазона для заголовка колонки */
export const priceRangeUnit = (scale: number) => (scale >= THOUSANDS_FROM ? 'тыс. $' : '$')

/** Объём в долларах: «12,3 млрд $» */
export const formatVolume = (value: number) => `${formatCompact(value)} $`

/** Кратность: «1,4×» */
export const formatRatio = (value: number) => `${oneDecimalFormatter.format(value)}×`

export const formatTime = (timestamp: number) => timeFormatter.format(new Date(timestamp))

/** Подпись ключа строки графика. Дневной ключ — день UTC, внутридневной — свеча в местном времени */
const keyDate = (key: string) => new Date(keyToMs(key))

/** «4 дек. 14:00» — подпись оси X и диапазона на 1ч */
export const formatKeyDateTime = (key: string) => {
  const date = keyDate(key)
  return `${localDayFormatter.format(date)} ${timeFormatter.format(date)}`
}

/** «4 дек., 14:35» — карточка значений */
export const formatKeyTooltip = (key: string) => {
  const date = keyDate(key)
  return `${localDayFormatter.format(date)}, ${timeFormatter.format(date)}`
}

/** Местная дата ключа «2026-12-04» — чтобы заметить смену суток */
const localDate = (key: string) => {
  const date = keyDate(key)
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

/** Ось X: 1д — «4 дек.», 1ч — «4 дек. 14:00», 5м — «14:35», а в полночь — «5 дек.» */
export const formatAxisKey = (key: string, interval: Interval) => {
  if (interval === '1d') return formatDayShort(key)
  if (interval === '1h') return formatKeyDateTime(key)

  const date = keyDate(key)
  return date.getHours() === 0 && date.getMinutes() === 0 ? localDayFormatter.format(date) : timeFormatter.format(date)
}

/** Подпись диапазона окна: 1д — «4 дек. — 3 мар.», 1ч — «4 дек. 14:00 — 5 дек. 02:00», 5м — «14:35 — 18:35» */
export const formatRangeKeys = (from: string, to: string, interval: Interval) => {
  if (interval === '1d') return `${formatDayShort(from)} — ${formatDayShort(to)}`
  if (interval === '1h') return `${formatKeyDateTime(from)} — ${formatKeyDateTime(to)}`
  if (localDate(from) === localDate(to)) return `${timeFormatter.format(keyDate(from))} — ${timeFormatter.format(keyDate(to))}`
  return `${formatKeyDateTime(from)} — ${formatKeyDateTime(to)}`
}

/** Заголовок карточки значений */
export const formatKeyTitle = (key: string, interval: Interval) =>
  interval === '1d' ? formatDayWeekday(key) : formatKeyTooltip(key)

const pluralRu = (count: number, forms: [string, string, string]) => {
  const last = count % 10
  const tens = count % 100
  if (tens >= 11 && tens <= 14) return forms[2]
  if (last === 1) return forms[0]
  return last >= 2 && last <= 4 ? forms[1] : forms[2]
}

const MINUTES_IN_HOUR = 60
const MINUTES_IN_DAY = 24 * MINUTES_IN_HOUR

/** «18 свечей · 1 ч 30 мин»; на дневных — «18 дн.» */
export const formatSpan = (bars: number, interval: Interval) => {
  if (interval === '1d') return `${bars} дн.`
  const candles = `${bars} ${pluralRu(bars, ['свеча', 'свечи', 'свечей'])}`
  const total = Math.round((bars * INTERVAL_CONFIG[interval].stepMs) / 60000)
  if (total <= 0) return candles

  const days = Math.floor(total / MINUTES_IN_DAY)
  const hours = Math.floor((total % MINUTES_IN_DAY) / MINUTES_IN_HOUR)
  const minutes = total % MINUTES_IN_HOUR
  const parts = [days > 0 ? `${days} дн.` : '', hours > 0 ? `${hours} ч` : '', minutes > 0 ? `${minutes} мин` : '']
  return `${candles} · ${parts.filter(Boolean).join(' ')}`
}
