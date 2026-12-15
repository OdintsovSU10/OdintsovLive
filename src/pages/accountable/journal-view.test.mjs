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
  assert.deepEqual(days[0].rows.map(r => r.id), ['d', 'e', 'f', 'g'])
  assert.deepEqual(days[1].rows.map(r => r.id), ['a', 'b', 'c'])
})

test('recently added entries come first, even if their operation date is older', () => {
  const entries = [
    row('start', '2026-12-21', 'issue', 76450000, 'RUB', { created_at: '2026-12-14T09:00:00Z' }),
    row('exchange', '2026-12-14', 'move', 35499900, 'RUB', { created_at: '2026-12-14T12:00:00Z', other_id: 'usd', other_currency: 'USD', received: 420000 }),
    row('fee', '2026-12-14', 'fee', 744000, 'RUB', { created_at: '2026-12-14T12:05:00Z' }),
  ]
  const days = groupByDay(entries, '2026-12-15')
  assert.deepEqual(days.map(d => [d.date, d.label]), [['2026-12-14', 'Вчера'], ['2026-12-21', '21 декабря']])
  assert.deepEqual(days[0].rows.map(r => r.id), ['fee', 'exchange'])
})

test('entries added at the same moment keep a stable order', () => {
  const entries = [
    row('move', '2026-12-14', 'move', 34755000, 'RUB', { created_at: '2026-12-15T11:08:14Z', other_id: 'usd', other_currency: 'USD', received: 420000 }),
    row('fee', '2026-12-14', 'fee', 744000, 'RUB', { created_at: '2026-12-15T11:08:14Z' }),
  ]
  const days = groupByDay(entries, '2026-12-15')
  assert.deepEqual(days[0].rows.map(r => r.id), ['fee', 'move'])
})

test('entries added at the same moment keep the legacy day order', () => {
  const entries = [
    row('14f73161', '2026-12-21', 'issue', 76450000, 'RUB', { created_at: '2026-12-15T11:08:14.025Z' }),
    row('3901f5a1', '2026-12-14', 'fee', 744000, 'RUB', { created_at: '2026-12-15T11:08:14.025Z' }),
    row('a9f83a37', '2026-12-14', 'move', 34755000, 'RUB', { created_at: '2026-12-15T11:08:14.025Z', other_id: 'usd', other_currency: 'USD', received: 420000 }),
  ]
  const days = groupByDay(entries, '2026-12-15')
  assert.deepEqual(days.map(d => d.date), ['2026-12-14', '2026-12-21'])
  assert.deepEqual(days[0].rows.map(r => r.id), ['3901f5a1', 'a9f83a37'])
})

test('empty journal has no day groups', () => {
  assert.deepEqual(groupByDay([], '2026-12-15'), [])
})
