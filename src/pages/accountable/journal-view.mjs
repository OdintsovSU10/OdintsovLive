import { summarize } from './ledger.mjs'

export function dayLabel(date, today) {
  if (date === today) return 'Сегодня'
  const yesterday = new Date(`${today}T12:00:00`)
  yesterday.setDate(yesterday.getDate() - 1)
  const y = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`
  if (date === y) return 'Вчера'
  const d = new Date(`${date}T12:00:00`)
  const month = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long' }).format(d)
  return d.getFullYear() === new Date(`${today}T12:00:00`).getFullYear() ? month : `${month} ${d.getFullYear()}`
}

const stamp = entry => {
  const value = entry.created_at ? Date.parse(entry.created_at) : 0
  return Number.isFinite(value) ? value : 0
}

export function groupByDay(entries, today = '') {
  const map = new Map()
  for (const entry of entries) {
    if (!map.has(entry.dated)) map.set(entry.dated, [])
    map.get(entry.dated).push(entry)
  }
  const latest = rows => rows.reduce((best, x) =>
    stamp(x) > stamp(best) || (stamp(x) === stamp(best) && x.id > best.id) ? x : best)
  return [...map].sort(([a, ra], [b, rb]) => {
    const x = latest(ra), y = latest(rb)
    return stamp(y) - stamp(x) || y.id.localeCompare(x.id) || b.localeCompare(a) || a.localeCompare(b)
  }).map(([date, rows]) => ({
    date,
    label: dayLabel(date, today),
    totals: summarize(rows, '').monthly,
    rows: rows.slice().sort((x, y) => stamp(y) - stamp(x) || x.id.localeCompare(y.id)),
  }))
}
