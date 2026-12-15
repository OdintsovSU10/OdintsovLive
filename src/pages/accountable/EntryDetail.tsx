import { useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import Dialog from './Dialog'
import Receipts from './Receipts'
import { EntryForm } from './Forms'
import { removeEntry, useAction } from './data'
import { exchangeRate, formatMoney } from './ledger.mjs'
import { accountName, labels, type Account, type Entry } from './types'

export default function EntryDetail({ entry, accounts, report, owner, close, refresh }: {
  entry: Entry; accounts: Account[]; report: string; owner: string; close: () => void; refresh: () => void;
}) {
  const [mode, setMode] = useState<'view' | 'edit' | 'confirm'>('view'), action = useAction()
  const names = new Map(accounts.map(x => [x.id, accountName(x)]))
  const rate = exchangeRate(entry)
  const title = mode === 'edit' ? `Исправить: ${labels[entry.kind]}` : mode === 'confirm' ? 'Удалить операцию?' : labels[entry.kind]
  const actionForEntry = entry.kind === 'issue' ? 'cash' : entry.kind === 'move' ? 'transfer' : entry.kind === 'refund' ? 'refund' : entry.kind === 'return' ? 'return' : 'expense'
  return <Dialog title={title} close={close}>
    {mode === 'edit' ? <EntryForm entry={entry} action={actionForEntry} accounts={accounts} report={report} saved={() => { close(); refresh() }} cancel={() => setMode('view')} />
      : mode === 'confirm' ? <>
        <p>Операция и все её документы будут удалены без возможности восстановления. Остатки и итоги изменятся.</p>
        <p><strong>{labels[entry.kind]} · {formatMoney(entry.amount, entry.currency)} {entry.currency}</strong></p>
        <div className="ac-line"><button onClick={() => setMode('view')}>Назад</button><button className="ac-danger" onClick={() => void action.run(async () => { await removeEntry(owner, entry.id); close(); refresh() })}>Удалить операцию</button></div>
        {action.busy && <p role="status">Удаляем операцию и документы…</p>}{action.error && <p role="alert">{action.error}</p>}
      </> : <>
        <div className="ac-detail-hero">
          <strong>{['issue', 'refund'].includes(entry.kind) ? '+' : '−'}{formatMoney(entry.amount, entry.currency)} {entry.currency}</strong>
          {entry.other_currency && entry.received !== null && <span>+{formatMoney(entry.received, entry.other_currency)} {entry.other_currency}</span>}
          <small>{new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${entry.dated}T12:00:00`))}</small>
        </div>
        <dl className="ac-detail-info">
          <div><dt>Счёт</dt><dd>{names.get(entry.account_id) ?? entry.currency}</dd></div>
          {entry.other_id && <div><dt>Куда</dt><dd>{names.get(entry.other_id) ?? entry.other_currency}</dd></div>}
          <div><dt>Вид</dt><dd>{labels[entry.kind]}</dd></div>
          {rate && <div><dt>Курс</dt><dd>{rate.long}</dd></div>}
          {entry.note && <div><dt>Примечание</dt><dd>{entry.note}</dd></div>}
        </dl>
        <Receipts prefix={`${owner}/${entry.id}`} />
        <div className="ac-line ac-detail-actions"><button onClick={() => setMode('edit')}><Pencil size={16} strokeWidth={1.5} />Исправить</button><button className="ac-danger" onClick={() => setMode('confirm')}><Trash2 size={16} strokeWidth={1.5} />Удалить</button></div>
        <small className="ac-detail-id">ID операции: {entry.id}</small>
      </>}
  </Dialog>
}
