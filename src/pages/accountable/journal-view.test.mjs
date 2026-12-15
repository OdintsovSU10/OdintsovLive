import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dayLabel, groupByDay } from './journal-view.mjs'

const row = (id, dated, kind, amount, currency = 'USD', extra = {}) => ({ id, dated, kind, amount, currency, account_id: 'cash', note: '', ...extra })

test('day labels use today, yesterday and Russian calendar dates', () => {
  assert.equal(dayLabel('2026-12-15', '2026-12-15'), 'Сегодня')
  assert.equal(dayLabel('2026-12-14', '2026-12-15'), 'Вчера')
  assert.equal(dayLabel('2026-12-04', '2026-12-15'), '4 декабря')
  assert.equal(dayLabel('2025-12-04', '2026-12-15'), '4 декабря 2025')
})

test('days are newest first; daily totals are net spending in separate currencies', () => {
  const entries = [
    row('a', '2026-12-14', 'issue', 10000),
    row('b', '2026-12-14', 'payment', 2500),
    row('c', '2026-12-14', 'refund', 500),
    row('d', '2026-12-15', 'fee', 100, 'THB'),
    row('e', '2026-12-15', 'move', 1000, 'USD', { other_id: 'card', other_currency: 'THB', received: 35000 }),
    row('f', '2026-12-15', 'return', 100, 'USD'),
    row('g', '2026-12-15', 'external', 300, 'THB'),
  ]
  const days = groupByDay(entries, '2026-12-15')
  assert.deepEqual(days.map(d => [d.date, d.label]), [['2026-12-15', 'Сегодня'], ['2026-12-14', 'Вчера']])
  assert.deepEqual(Object.fromEntries(Object.entries(days[0].totals).map(([k, v]) => [k, String(v)])), { THB: '400' })
  assert.deepEqual(Object.fromEntries(Object.entries(days[1].totals).map(([k, v]) => [k, String(v)])), { USD: '2000' })
  assert.equal(days[0].rows.length, 4)
  assert.equal(days[1].rows.length, 3)
  assert.deepEqual(days[0].rows.map(r => r.id), ['g', 'f', 'e', 'd'])
  assert.deepEqual(days[1].rows.map(r => r.id), ['c', 'b', 'a'])
})

test('empty journal has no day groups', () => {
  assert.deepEqual(groupByDay([], '2026-12-15'), [])
})
