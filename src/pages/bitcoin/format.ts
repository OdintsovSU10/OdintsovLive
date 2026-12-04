const shortDayFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const fullDayFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC'
})
const timeFormatter = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' })
const usdFormatter = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const compactFormatter = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 1 })
const plainNumberFormatter = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 })

/** Ключ дня 'YYYY-MM-DD' (UTC) */
export const dayKey = (timestamp: number) => new Date(timestamp).toISOString().slice(0, 10)

const dayToDate = (day: string) => new Date(`${day}T00:00:00Z`)

/** «4 дек.» */
export const formatDayShort = (day: string) => shortDayFormatter.format(dayToDate(day))

/** «4 декабря 2026 г.» */
export const formatDayFull = (day: string) => fullDayFormatter.format(dayToDate(day))

export const formatUsd = (value: number) => usdFormatter.format(value)
export const formatCompact = (value: number) => compactFormatter.format(value)
export const formatNumber = (value: number) => plainNumberFormatter.format(value)

/** Со знаком: «+1,2%» */
export const formatPercent = (value: number) => `${value > 0 ? '+' : ''}${(value * 100).toFixed(1).replace('.', ',')}%`

/** Без знака: «12,3%» */
export const formatShare = (value: number) => `${(value * 100).toFixed(1).replace('.', ',')}%`


export const formatTime = (timestamp: number) => timeFormatter.format(new Date(timestamp))
