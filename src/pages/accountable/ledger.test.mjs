import { test } from 'node:test'
import assert from 'node:assert/strict'
import { summarize, minor, decimal } from './ledger.mjs'

const row = (kind, amount, extra={}) => ({kind,amount,account_id:'cash',currency:'USD',dated:'2026-01-31',...extra})
test('exchange is atomic, fees counted once, refunds reduce spending on refund date', () => {
  const card = { account_id:'card',currency:'JPY',dated:'2026-02-01' }
  const journal = [row('issue',10000),row('move',5000,{other_id:'card',other_currency:'JPY',received:7400}), row('fee',100),row('payment',2000,card),row('external',500,card),row('refund',200,card),row('return',1000)]
  const totals = summarize(journal,'2026-02')
  assert.deepEqual(totals.issued,{USD:10000n}); assert.deepEqual(totals.returned,{USD:1000n})
  assert.deepEqual(totals.remaining,{USD:3900n,JPY:5100n}); assert.deepEqual(totals.balances,{cash:3900n,card:5100n})
  assert.deepEqual(totals.spending,{USD:100n,JPY:2300n}); assert.deepEqual(totals.monthly,{JPY:2300n})
  assert.equal(summarize(journal.slice(0,-1)).remaining.USD,4900n)
  assert.equal(summarize([...journal.slice(0,-1),row('return',500)]).remaining.USD,4400n)
})
test('internal top-up is not an expense; amounts retain currency precision', () => {
  const totals = summarize([row('issue',100),row('move',70,{other_id:'card',other_currency:'USD',received:70})])
  assert.deepEqual(totals.remaining,{USD:100n}); assert.deepEqual(totals.spending,{})
  assert.equal(minor('0,001','KWD'),1); assert.equal(decimal(-1n,'KWD'),'-0.001'); assert.equal(decimal(123,'JPY'),'123')
  for (const s of ['0','-1','1.1','1e3','1.2.3','1000000000000000']) assert.throws(() => minor(s,'JPY'))
})
test('editing or removing an exchange recalculates both currencies', () => {
  const issue=row('issue',500), move=row('move',100,{other_id:'card',other_currency:'EUR',received:93})
  assert.deepEqual(summarize([issue,move]).balances,{cash:400n,card:93n})
  assert.deepEqual(summarize([issue,{...move,amount:200,received:187}]).remaining,{USD:300n,EUR:187n})
  assert.deepEqual(summarize([issue]).balances,{cash:500n})
})
test('a later refund is negative spending only in its own month', () => {
  const journal=[row('payment',123),row('refund',123,{dated:'2026-02-01'})]
  assert.deepEqual(summarize(journal,'2026-02').monthly,{USD:-123n})
  assert.deepEqual(summarize(journal,'2026-01').monthly,{USD:123n})
  assert.deepEqual(summarize(journal,'2026-03').monthly,{})
  assert.equal(summarize(journal).spending.USD,0n)
})
test('journal totals remain exact beyond the safe integer range', () => {
  const amount=minor('9999999999999.99','USD')
  assert.equal(decimal(summarize(Array(12).fill(row('issue',amount))).issued.USD,'USD'),'119999999999999.88')
  assert.throws(()=>minor('1','XXX'))
})
test('all receipts count once regardless of date or account; month never filters balances', () => {
  const journal = [
    row('issue',10000),
    row('issue',2500,{dated:'2026-02-05'}),
    row('issue',3000,{account_id:'card',dated:'2026-02-06'}),
    row('move',2000,{other_id:'card',other_currency:'USD',received:2000,dated:'2026-02-07'}),
    row('payment',500,{account_id:'card',dated:'2026-02-08'}),
  ]
  const totals=summarize(journal,'2026-02')
  assert.deepEqual(totals.issued,{USD:15500n})
  assert.deepEqual(totals.remaining,{USD:15000n})
  assert.deepEqual(totals.balances,{cash:10500n,card:4500n})
  for (const month of ['', '2026-01', '2026-03']) {
    const filtered=summarize(journal,month)
    for (const key of ['issued','remaining','balances','spending','returned']) assert.deepEqual(filtered[key],totals[key])
  }
})
