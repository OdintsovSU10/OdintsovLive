import type { Entry } from './types'
export const currencies: string[]
export function minor(input: string, currency: string): number
export function decimal(amount: bigint|number, currency: string): string
export function formatMoney(amount: bigint|number, currency: string): string
export function summarize(entries: Entry[], month?: string): Record<'balances'|'remaining'|'issued'|'spending'|'monthly'|'returned', Record<string,bigint>>
