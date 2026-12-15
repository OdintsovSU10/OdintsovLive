export type PaymentPeriod = 'monthly' | 'yearly' | 'once'

export interface Subscription {
  id: string
  owner: string
  report_id: string
  account_id: string
  currency: 'USD'
  email: string
  service: string
  plan: string
  amount_cents: number
  period: PaymentPeriod
  next_payment: string | null
  last_paid_at: string | null
  active: boolean
  note: string
  created_at: string
  updated_at: string
}

export interface SubscriptionPayment {
  id: string
  owner: string
  subscription_id: string | null
  report_id: string
  account_id: string
  currency: 'USD'
  service: string
  email: string
  plan: string
  period: PaymentPeriod
  paid_at: string
  amount_cents: number
  fee_cents: number
  entry_id: string | null
  fee_entry_id: string | null
  note: string
  created_at: string
}

export const periodLabels: Record<PaymentPeriod, string> = {
  monthly: 'каждый месяц',
  yearly: 'каждый год',
  once: 'разово'
}

export const servicePresets = [
  { name: 'Claude', plans: ['Pro', 'Max 5x', 'Max 20x', 'Team'] },
  { name: 'ChatGPT', plans: ['Plus', 'Pro', 'Team', 'Business'] },
  { name: 'Cursor', plans: ['Pro', 'Pro+', 'Ultra', 'Teams'] },
  { name: 'Google Antigravity', plans: ['Free', 'Pro', 'Ultra'] }
]
