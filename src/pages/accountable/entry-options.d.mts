import type { Account, Kind } from './types'
export type EntryAction = 'cash'|'receipt'|'exchange'|'topup'|'transfer'|'expense'|'refund'|'return'
export const entryActions: Record<EntryAction, { title: string; kinds: Kind[] }>
export function sourceAccounts(accounts: Account[], action: EntryAction, originalAccountId?: string): Account[]
export function targetAccounts(accounts: Account[], action: EntryAction, sourceId: string): Account[]
