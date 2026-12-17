export const entryActions = {
  cash: { title: 'Внести наличные', kinds: ['issue'] },
  receipt: { title: 'Получить деньги', kinds: ['issue'] },
  exchange: { title: 'Обмен', kinds: ['move'] },
  topup: { title: 'На карту', kinds: ['move'] },
  transfer: { title: 'Между своими счетами', kinds: ['move'] },
  expense: { title: 'Расход', kinds: ['payment', 'external', 'fee'] },
  refund: { title: 'Возврат покупки', kinds: ['refund'] },
  return: { title: 'Возврат остатка', kinds: ['return'] },
}

export function sourceAccounts(accounts, action, originalAccountId) {
  return accounts.filter(a => !['cash', 'receipt'].includes(action) || a.kind === 'cash' || a.id === originalAccountId)
}

export function targetAccounts(accounts, action, sourceId) {
  const source = accounts.find(a => a.id === sourceId)
  if (!source) return []
  return accounts.filter(a => a.id !== sourceId &&
    (action !== 'topup' || a.kind === 'card') &&
    (action !== 'exchange' || a.currency !== source.currency))
}
