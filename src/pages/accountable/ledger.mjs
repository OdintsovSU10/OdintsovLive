export const currencies = 'RUB USD EUR GBP CHF CNY JPY KRW KZT KGS UZS AMD AZN GEL BYN TRY AED THB VND INR CAD AUD HKD SGD PLN CZK SEK NOK DKK IDR BHD KWD OMR'.split(' ')
function digits(currency) {
  if (!currencies.includes(currency)) throw new Error('Валюта не поддерживается')
  if (['JPY','KRW','VND'].includes(currency)) return 0
  if (['BHD','KWD','OMR'].includes(currency)) return 3
  return 2
}
export function minor(input, currency) {
  const [whole, fraction = ''] = input.trim().replace(',', '.').split('.')
  const n = digits(currency)
  if (!/^\d+([.,]\d+)?$/.test(input.trim()) || fraction.length > n) throw new Error(`Для ${currency} допустимо знаков после запятой: ${n}`)
  const amount = Number(whole + fraction.padEnd(n,'0'))
  if (amount < 1 || amount > 999999999999999) throw new Error('Сумма вне допустимого диапазона')
  return amount
}
export function decimal(amount, currency) {
  const n = digits(currency), value = BigInt(amount)
  const s = String(value < 0n ? -value : value).padStart(n+1,'0')
  return (value < 0n ? '-' : '') + (n ? s.slice(0,-n) + '.' + s.slice(-n) : s)
}
export function formatMoney(amount, currency) {
  const [whole, fraction] = decimal(amount, currency).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')
  return grouped + (fraction === undefined ? '' : '.' + fraction)
}
export function exchangeRate(entry) {
  if (!entry || entry.kind !== 'move' || !entry.other_currency || entry.received == null || entry.currency === entry.other_currency) return null
  const from = digits(entry.currency), to = digits(entry.other_currency)
  const denominator = BigInt(entry.received) * 10n ** BigInt(from)
  if (denominator === 0n) return null
  const scaled = (BigInt(entry.amount) * 10n ** BigInt(to) * 10000n + denominator / 2n) / denominator
  const whole = String(scaled / 10000n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')
  let fraction = String(scaled % 10000n).padStart(4, '0').replace(/0+$/, '')
  if (fraction.length < 2) fraction = fraction.padEnd(2, '0')
  const text = `${whole}.${fraction}`
  return { short: `${text} ${entry.currency}/${entry.other_currency}`, long: `1 ${entry.other_currency} = ${text} ${entry.currency}` }
}
export function summarize(entries, month = '') {
  const balances = {}, remaining = {}, issued = {}, spending = {}, monthly = {}, returned = {}
  const add = (map, key, delta) => { map[key] = (map[key] ?? 0n) + delta }
  for (const e of entries) {
    const a = BigInt(e.amount), c = e.currency
    const delta = ['issue','refund'].includes(e.kind) ? a : -a
    add(balances,e.account_id,delta); add(remaining,c,delta)
    if (e.kind === 'move') {
      add(balances,e.other_id,BigInt(e.received)); add(remaining,e.other_currency,BigInt(e.received))
    } else if (e.kind === 'issue') add(issued,c,a)
    else if (e.kind === 'return') add(returned,c,a)
    else {
      add(spending,c,-delta)
      if (e.dated.startsWith(month)) add(monthly,c,-delta)
    }
  }
  return { balances, remaining, issued, spending, monthly, returned }
}
