import { test } from 'node:test'
import assert from 'node:assert/strict'
import { entryActions, sourceAccounts, targetAccounts } from './entry-options.mjs'

const accounts = [
  { id: 'usd', kind: 'cash', currency: 'USD' },
  { id: 'eur', kind: 'cash', currency: 'EUR' },
  { id: 'card-usd', kind: 'card', currency: 'USD' },
  { id: 'card-eur', kind: 'card', currency: 'EUR' },
]
const ids = rows => rows.map(a => a.id)
test('cash entry accepts only cash; historical card receipts remain editable', () => {
  assert.deepEqual(ids(sourceAccounts(accounts, 'cash')), ['usd', 'eur'])
  assert.deepEqual(ids(sourceAccounts(accounts, 'receipt')), ['usd', 'eur'])
  assert.deepEqual(ids(sourceAccounts(accounts, 'cash', 'card-usd')), ['usd', 'eur', 'card-usd'])
  assert.deepEqual(sourceAccounts(accounts.filter(a => a.kind === 'card'), 'cash'), [])
  assert.deepEqual(sourceAccounts(accounts, 'expense'), accounts)
})
test('top-up targets only another card; exchange requires another currency', () => {
  assert.deepEqual(ids(targetAccounts(accounts, 'topup', 'usd')), ['card-usd', 'card-eur'])
  assert.deepEqual(ids(targetAccounts(accounts, 'topup', 'card-usd')), ['card-eur'])
  assert.deepEqual(ids(targetAccounts(accounts, 'exchange', 'usd')), ['eur', 'card-eur'])
  assert.deepEqual(ids(targetAccounts(accounts, 'transfer', 'usd')), ['eur', 'card-usd', 'card-eur'])
  assert.deepEqual(targetAccounts(accounts, 'exchange', 'missing'), [])
  assert.deepEqual(targetAccounts([accounts[0]], 'transfer', 'usd'), [])
})
test('actions keep cash receipts and returns out of expense kinds', () => {
  assert.deepEqual(entryActions.cash.kinds, ['issue'])
  assert.deepEqual(entryActions.receipt.kinds, ['issue'])
  assert.deepEqual(entryActions.expense.kinds, ['payment', 'external', 'fee'])
  for (const action of ['exchange', 'topup', 'transfer']) assert.deepEqual(entryActions[action].kinds, ['move'])
  assert.deepEqual(entryActions.refund.kinds, ['refund'])
  assert.deepEqual(entryActions.return.kinds, ['return'])
})
