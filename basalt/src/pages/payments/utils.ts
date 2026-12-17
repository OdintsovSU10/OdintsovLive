import { periodLabels, type PaymentPeriod, type Subscription } from './types'

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const shortDate = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short', year: 'numeric' })

export function formatUsd(cents: number): string {
  return usd.format(cents / 100)
}

export function usdInput(cents: number): string {
  return (cents / 100).toFixed(2)
}

export function parseUsd(value: string, allowZero = false): number {
  const normalized = value.trim().replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    throw new Error('Сумма в USD: до двух знаков после запятой')
  }
  const [whole, fraction = ''] = normalized.split('.')
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  if (!Number.isSafeInteger(cents) || cents > 999999999999999 || (allowZero ? cents < 0 : cents < 1)) {
    throw new Error('Сумма вне допустимого диапазона')
  }
  return cents
}

export function monthlyCents(subscription: Pick<Subscription, 'amount_cents' | 'period' | 'active'>): number {
  if (!subscription.active) return 0
  if (subscription.period === 'monthly') return subscription.amount_cents
  if (subscription.period === 'yearly') return Math.round(subscription.amount_cents / 12)
  return 0
}

export function todayIso(): string {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function formatDate(value: string | null): string {
  if (!value) return 'не задана'
  return shortDate.format(new Date(`${value}T12:00:00`))
}

export function daysUntil(value: string): number {
  const today = new Date()
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const target = new Date(`${value}T12:00:00`)
  return Math.round((target.getTime() - start.getTime()) / 86400000)
}

export type DueTone = 'past' | 'today' | 'soon' | 'future' | 'none'

export function due(value: string | null): { text: string; tone: DueTone } {
  if (!value) return { text: 'Дата не задана', tone: 'none' }
  const days = daysUntil(value)
  if (days < 0) return { text: `Просрочено на ${Math.abs(days)} дн.`, tone: 'past' }
  if (days === 0) return { text: 'Сегодня', tone: 'today' }
  if (days <= 7) return { text: `Через ${days} дн.`, tone: 'soon' }
  return { text: formatDate(value), tone: 'future' }
}

export function periodText(period: PaymentPeriod): string {
  return periodLabels[period]
}
