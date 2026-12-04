const shortDayFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const dayYearFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const weekdayFormatter = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', timeZone: 'UTC' })
const timeFormatter = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' })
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

/** Со знаком: «+1,2%» */
export const formatPercent = (value: number) => `${value > 0 ? '+' : ''}${(value * 100).toFixed(1).replace('.', ',')}%`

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
