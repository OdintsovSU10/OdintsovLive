import { supabase } from '../../lib/supabase'
import { rows } from '../accountable/data'
import type { Account, Report } from '../accountable/types'
import type { Subscription, SubscriptionPayment } from './types'

export interface PaymentsData {
  reports: Report[]
  accounts: Account[]
  subscriptions: Subscription[]
  payments: SubscriptionPayment[]
}

export async function loadPayments(owner: string): Promise<PaymentsData> {
  const [reports, accounts, subscriptions, payments] = await Promise.all([
    rows<Report>('ac_reports', owner),
    rows<Account>('ac_accounts', owner),
    rows<Subscription>('pay_subscriptions', owner),
    rows<SubscriptionPayment>('pay_payments', owner)
  ])

  return { reports, accounts, subscriptions, payments }
}

export async function deleteSubscription(owner: string, id: string): Promise<void> {
  const { error } = await supabase
    .from('pay_subscriptions')
    .delete()
    .eq('owner', owner)
    .eq('id', id)

  if (error) throw error
}
