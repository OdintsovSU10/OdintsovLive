import type { Entry } from './types'
export function dayLabel(date: string, today: string): string
export function groupByDay(entries: Entry[], today?: string): Array<{ date: string; label: string; totals: Record<string, bigint>; rows: Entry[] }>
