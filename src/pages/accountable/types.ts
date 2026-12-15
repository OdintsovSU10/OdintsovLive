export interface Report { id: string; title: string; purpose: string; starts: string; ends: string | null }
export interface Account { id: string; report_id: string; title: string; currency: string; kind: 'cash'|'card'; country: string|null; last4: string|null }
export const labels = { issue: 'Получено', move: 'Обмен / перемещение', payment: 'Оплата', external: 'Перевод получателю', fee: 'Комиссия', refund: 'Возврат покупки', return: 'Возврат остатка' }
export type Kind = keyof typeof labels
export interface Entry { id: string; kind: Kind; dated: string; note: string; account_id: string; currency: string; amount: number; other_id: string|null; other_currency: string|null; received: number|null; created_at?: string }
export function accountName(a: Account) { return `${a.title}${a.last4 ? ` •••• ${a.last4}` : ''} (${a.currency})` }
export function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` }
export function message(e: unknown) { return e && typeof e === 'object' && 'message' in e ? String(e.message) : 'Не удалось выполнить запрос' }
