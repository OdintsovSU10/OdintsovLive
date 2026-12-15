import { useCallback, useContext, useState } from 'react'
import { ArrowDownUp, Briefcase, CreditCard, MoreHorizontal, Plus, Receipt, Trash2, Wallet, type LucideIcon } from 'lucide-react'
import { ReportForm, AccountForm, EntryForm, CashForm } from './Forms'
import Dialog from './Dialog'
import Journal, { Totals } from './Journal'
import { rows, removeReport, PageLock, usePageLock, useAction, useLoad } from './data'
import { formatMoney, summarize } from './ledger.mjs'
import { entryActions, type EntryAction } from './entry-options.mjs'
import { labels, today, type Account, type Report, type Entry } from './types'
import './accountable.css'

type Panel = 'accounts' | 'totals' | 'new-report' | 'delete-report' | null

const quickActions: { action: EntryAction; Icon: LucideIcon }[] = [
  { action: 'cash', Icon: Wallet },
  { action: 'expense', Icon: Receipt },
  { action: 'exchange', Icon: ArrowDownUp },
  { action: 'topup', Icon: CreditCard },
  { action: 'receipt', Icon: Plus },
]
const rareActions: { action: EntryAction; Icon: LucideIcon }[] = [
  { action: 'transfer', Icon: ArrowDownUp },
  { action: 'refund', Icon: Wallet },
  { action: 'return', Icon: Wallet },
]

function Waiting({ error, retry }: { error: string; retry: () => void }) {
  return error ? <p role="alert">{error} <button onClick={retry}>Повторить загрузку</button></p> : <p role="status">Загрузка…</p>
}

export default function AccountablePage({ owner }: { owner: string }) {
  const lock = usePageLock()
  return <PageLock.Provider value={lock}><Workspace owner={owner} /></PageLock.Provider>
}

function Workspace({ owner }: { owner: string }) {
  const page = useContext(PageLock)
  const load = useCallback(() => rows<Report>('ac_reports', owner), [owner])
  const { data, error, refresh } = useLoad(load)
  const [id, select] = useState('')
  const [sheet, showSheet] = useState(false), [menu, showMenu] = useState(false)
  const [panel, setPanel] = useState<Panel>(null)
  const [form, setForm] = useState<Entry | EntryAction | null>(null)
  const [confirmation, setConfirmation] = useState('')
  const deletion = useAction()

  const reports = data?.slice().sort((a, b) => b.starts.localeCompare(a.starts) || a.title.localeCompare(b.title))
  const report = reports?.find(x => x.id === id) ?? reports?.[0]
  const detailLoad = useCallback(() => report
    ? Promise.all([rows<Account>('ac_accounts', owner, report.id), rows<Entry>('ac_entries', owner, report.id)])
      .then(([accounts, entries]) => ({ accounts, entries }))
    : Promise.resolve(null), [owner, report?.id])
  const detail = useLoad(detailLoad)

  if (!data || !reports) return <div className="ac-page"><h1><Briefcase strokeWidth={1.5} />Подотчёт</h1><Waiting error={error} retry={refresh} /></div>

  const accounts = detail.data?.accounts ?? [], entries = detail.data?.entries ?? []
  const totals = summarize(entries)
  const empty = !entries.length, cashAccounts = accounts.filter(x => x.kind === 'cash')
  const close = () => { setForm(null); detail.refresh() }
  const openPanel = (next: Panel) => { showSheet(false); showMenu(false); setPanel(next) }
  const choose = (action: EntryAction) => { showSheet(false); showMenu(false); setForm(action) }
  const menuItem = (label: string, Icon: LucideIcon, run: () => void) =>
    <button key={label} onClick={run}><Icon size={20} strokeWidth={1.5} />{label}</button>

  return <div className="ac-page">
    <h1><Briefcase strokeWidth={1.5} />Подотчёт</h1>
    <fieldset className="ac-controls" disabled={!!page?.busy} aria-label="Управление отчётами">
      {reports.length > 0 && <div className="ac-report-picker">
        <label><span className="ac-sr-only">Текущий отчёт</span><select value={report?.id} onChange={e => select(e.target.value)}>{reports.map(x => <option key={x.id} value={x.id}>{x.title} · {x.starts}</option>)}</select></label>
        <button className="ac-icon" aria-label="Ещё" onClick={() => showMenu(true)}><MoreHorizontal size={22} strokeWidth={1.5} /></button>
      </div>}
      {!reports.length && <section className="ac-empty"><Briefcase size={36} strokeWidth={1.5} /><h2>Первый подотчёт</h2><p>Создайте отчёт, затем внесите деньги на руках.</p><button className="ac-primary" onClick={() => openPanel('new-report')}>Создать отчёт</button></section>}
      {report && <>
        <header className="ac-report-heading"><div><h2>{report.title}</h2><small>{report.starts} — {report.ends ?? 'без даты окончания'}</small></div></header>
        <button className="ac-add ac-primary" onClick={() => showSheet(true)}><Plus size={22} strokeWidth={1.5} />Добавить операцию</button>
        {detail.error && <p role="alert">{detail.error} <button onClick={detail.refresh}>Повторить загрузку</button></p>}
        {!detail.data ? <Waiting error="" retry={detail.refresh} /> : !empty && accounts.length > 0 && <section className="ac-overview" aria-label="Остатки по счетам">
          <div className="ac-section-head"><h3>Сейчас на счетах</h3><small>За весь отчёт</small></div>
          <div className="ac-balances">{accounts.map(x => <article className={`ac-balance ac-balance-${x.kind}`} key={x.id}>
            <div className="ac-balance-title">{x.kind === 'card' ? <CreditCard size={18} strokeWidth={1.5} /> : <Wallet size={18} strokeWidth={1.5} />}<span>{x.title}</span></div>
            <strong>{formatMoney(totals.balances[x.id] ?? 0n, x.currency)} <span>{x.currency}</span></strong>
            <small>{x.kind === 'card' ? `Карта •••• ${x.last4 ?? '—'}` : 'Наличные'}{x.country && ` · ${x.country}`}</small>
          </article>)}</div>
        </section>}
        {empty && <section className="ac-empty ac-empty-compact"><Wallet size={32} strokeWidth={1.5} /><h2>Сколько денег на руках?</h2><p>Внесите наличные по валютам — счёт создастся автоматически.</p></section>}
        <Journal entries={entries} accounts={accounts} owner={owner} report={report.id} refresh={detail.refresh} />
      </>}
    </fieldset>

    {sheet && <Dialog title="Новая операция" variant="sheet" close={() => showSheet(false)}>
      <div className="ac-sheet-list">{quickActions.map(({ action, Icon }) =>
        <button key={action} onClick={() => choose(action)}><Icon size={22} strokeWidth={1.5} />{entryActions[action].title}</button>)}</div>
    </Dialog>}
    {menu && <Dialog title="Ещё" variant="sheet" close={() => showMenu(false)}>
      <div className="ac-sheet-list">
        {rareActions.map(({ action, Icon }) => <button key={action} onClick={() => choose(action)}><Icon size={20} strokeWidth={1.5} />{entryActions[action].title}</button>)}
        {menuItem('Добавить счёт', Plus, () => openPanel('accounts'))}
        {menuItem('Итоги отчёта', Receipt, () => openPanel('totals'))}
        {menuItem('Новый отчёт', Briefcase, () => openPanel('new-report'))}
        {menuItem('Удалить отчёт', Trash2, () => { setConfirmation(''); openPanel('delete-report') })}
      </div>
    </Dialog>}
    {panel === 'accounts' && report && <Dialog title="Добавить счёт" close={() => setPanel(null)}>
      <p>Для карты указывайте только последние 4 цифры. Полный номер, срок действия и CVV не нужны.</p>
      <AccountForm report={report.id} saved={() => { setPanel(null); detail.refresh() }} />
    </Dialog>}
    {panel === 'totals' && <Dialog title="Итоги отчёта" close={() => setPanel(null)}><div className="ac-grid">{(([
      ['Полученные средства', totals.issued], ['Расходы за вычетом возвратов', totals.spending],
      ['Возвращено выдавшему', totals.returned], ['Остатки', totals.remaining],
    ] as const).map(([title, values]) => <div key={title}><h3>{title}</h3><Totals values={values} /></div>))}</div></Dialog>}
    {panel === 'new-report' && <Dialog title="Новый отчёт" close={() => setPanel(null)}><ReportForm saved={newId => { select(newId); setPanel(null); refresh() }} /></Dialog>}
    {panel === 'delete-report' && report && <Dialog title="Удалить отчёт?" close={() => setPanel(null)}>
      <p>Все операции, счета и вложения отчёта «{report.title}» будут удалены без возможности восстановления.</p>
      <form onSubmit={e => { e.preventDefault(); void deletion.run(async () => {
        if (confirmation !== report.title) throw new Error('Название не совпало. Ничего не удалено.')
        await removeReport(owner, report); setPanel(null); select(''); refresh()
      }) }}>
        <label>Для подтверждения введите точное название: <strong>{report.title}</strong><input value={confirmation} onChange={e => setConfirmation(e.target.value)} required autoComplete="off" /></label>
        <div className="ac-line"><button type="button" onClick={() => setPanel(null)}>Назад, сохранить отчёт</button><button type="submit" className="ac-danger" disabled={confirmation !== report.title}>Удалить навсегда</button></div>
      </form>
      {deletion.busy && <p role="status">Удаляем файлы и отчёт…</p>}{deletion.error && <p role="alert">{deletion.error}</p>}
    </Dialog>}
    {form && <Dialog title={typeof form === 'string' ? entryActions[form].title : `Исправить: ${labels[form.kind]}`} close={() => setForm(null)}>
      {typeof form === 'string' && (form === 'cash' || form === 'receipt') ? <>
        <p>{form === 'cash' ? 'Укажите наличные на дату начала учёта. Не повторяйте суммы, уже внесённые в журнал.' : 'Только новые подотчётные наличные. Не повторяйте начальный остаток или деньги от обмена.'}</p>
        <CashForm key={form} action={form} report={report!.id} accounts={cashAccounts} initialDate={form === 'cash' ? report!.starts : today()} saved={close} cancel={() => setForm(null)} />
      </> : <>
        {typeof form === 'string' && ['exchange', 'topup', 'transfer'].includes(form) && <p>Это перемещение, не расход. Укажите фактические суммы без отдельной комиссии.</p>}
        <EntryForm key={typeof form === 'string' ? form : form.id} entry={typeof form === 'string' ? undefined : form}
          action={typeof form === 'string' ? form : form.kind === 'issue' ? 'cash' : form.kind === 'move' ? 'transfer' : form.kind === 'refund' ? 'refund' : form.kind === 'return' ? 'return' : 'expense'}
          accounts={accounts} report={report!.id} initialDate={today()} saved={close} cancel={() => setForm(null)} />
      </>}
    </Dialog>}
  </div>
}
