import { useCallback, useState } from 'react'
import { ArrowDownUp, Briefcase, CreditCard, MoreHorizontal, Plus, Receipt, Wallet } from 'lucide-react'
import { ReportForm, AccountForm, EntryForm, CashForm } from './Forms'
import Dialog from './Dialog'
import Journal, { Totals } from './Journal'
import { rows, removeReport, PageLock, usePageLock, useAction, useLoad } from './data'
import { formatMoney, summarize } from './ledger.mjs'
import { entryActions, type EntryAction } from './entry-options.mjs'
import { labels, today, type Account, type Report, type Entry } from './types'
import './accountable.css'

function Waiting({error,retry}:{error:string;retry:()=>void}) {
  return error ? <p role="alert">{error} <button onClick={retry}>Повторить загрузку</button></p> : <p role="status">Загрузка…</p>
}
function Detail({report,owner}:{report:Report;owner:string}) {
  const load=useCallback(()=>Promise.all([rows<Account>('ac_accounts',owner,report.id),rows<Entry>('ac_entries',owner,report.id)]),[owner,report.id])
  const {data,error,refresh}=useLoad(load)
  const [form,setForm]=useState<Entry|EntryAction|null>(null), [month,setMonth]=useState('')
  const [addingAccount,showAccount]=useState(false)
  if (!data) return <Waiting error={error} retry={refresh}/>
  const [accounts,entries]=data, totals=summarize(entries,month)
  const close=()=>{setForm(null);refresh()}
  const cashAccounts=accounts.filter(x=>x.kind==='cash'), empty=!entries.length
  const buttons=(actions:EntryAction[])=><div className="ac-line">{actions.map(action=><button key={action} disabled={!!form || (!accounts.length && action!=='cash' && action!=='receipt')} onClick={()=>setForm(action)}>{entryActions[action].title}</button>)}</div>
  return <>
    <header className="ac-report-heading"><div><h2>{report.title}</h2>{report.purpose && <p>{report.purpose}</p>}<small>{report.starts} — {report.ends??'без даты окончания'}</small></div><span className="ac-report-tag">Суммы по валютам</span></header>
    {empty && <section className="ac-empty"><Wallet size={36} strokeWidth={1.5}/><h2>Сколько денег на руках?</h2><p>Внесите подотчётные наличные по валютам на дату начала учёта. Наличный счёт создастся автоматически — никаких предварительных настроек.</p><button className="ac-primary" onClick={()=>setForm('cash')}><Plus size={20} strokeWidth={1.5}/>Внести наличные</button><small>Запишите деньги один раз. Обмен и расходы добавите следующим шагом.</small></section>}
    {accounts.length>0 && <section className="ac-overview" aria-label="Остатки по счетам"><div className="ac-section-head"><h3>Сейчас на счетах</h3><small>За весь отчёт</small></div><div className="ac-balances">{accounts.map(x=><article className={`ac-balance ac-balance-${x.kind}`} key={x.id}><div className="ac-balance-title">{x.kind==='card'?<CreditCard size={18} strokeWidth={1.5}/>:<Wallet size={18} strokeWidth={1.5}/>}<span>{x.title}</span></div><strong>{formatMoney(totals.balances[x.id]??0n,x.currency)} <span>{x.currency}</span></strong><small>{x.kind==='card'?`Карта •••• ${x.last4??'—'}`:'Наличные'}{x.country && ` · ${x.country}`}</small></article>)}</div></section>}
    {accounts.length>0 && <nav className="ac-quick" aria-label="Новая операция">
      <button onClick={()=>setForm('exchange')}><ArrowDownUp size={21} strokeWidth={1.5}/>Обмен</button>
      <button onClick={()=>setForm('topup')}><CreditCard size={21} strokeWidth={1.5}/>На карту</button>
      <button className="ac-primary" onClick={()=>setForm('expense')}><Receipt size={21} strokeWidth={1.5}/>Расход</button>
      <button onClick={()=>setForm('receipt')}><Plus size={21} strokeWidth={1.5}/>Получить деньги</button>
    </nav>}
    <Journal entries={entries} accounts={accounts} owner={owner} month={month} setMonth={setMonth} monthly={totals.monthly} edit={setForm} refresh={refresh}/>
    <details className="ac-secondary"><summary>Счета и другие действия</summary><div className="ac-secondary-body"><h3>Управление счетами</h3><p>Для обмена добавьте счёт в нужной валюте, для пополнения — свою карту.</p><button onClick={()=>showAccount(true)}><Plus size={18} strokeWidth={1.5}/>Добавить счёт</button><h3>Поступления и возвраты</h3>{buttons(['cash','receipt','transfer','refund','return'])}<p>Возврат покупки уменьшает расходы. Возврат остатка — передача денег выдавшему.</p></div></details>
    <details className="ac-secondary"><summary>Итоги отчёта за весь период</summary><div className="ac-grid">{([
      ['Полученные средства',totals.issued],['Расходы за вычетом возвратов',totals.spending],['Возвращено выдавшему',totals.returned],['Остатки',totals.remaining],
    ] as const).map(([title,values])=><div key={title}><h3>{title}</h3><Totals values={values}/></div>)}</div></details>
    <p className="ac-page-note">Обмен и переводы между своими счетами — не расходы. Вводите сумму без отдельной комиссии; комиссию запишите расходом. Храните только последние 4 цифры карты.</p>
    {addingAccount && <Dialog title="Добавить счёт" close={()=>showAccount(false)}><p>Для карты указывайте только последние 4 цифры. Полный номер, срок действия и CVV не нужны.</p><AccountForm report={report.id} saved={()=>{showAccount(false);refresh()}}/></Dialog>}
    {form && <Dialog title={typeof form==='string'?entryActions[form].title:`Исправить: ${labels[form.kind]}`} close={()=>setForm(null)}>
      {typeof form==='string' && (form==='cash' || form==='receipt') ? <><p>{form==='cash'?'Укажите наличные на дату начала учёта. Не повторяйте суммы, уже внесённые в журнал.':'Только новые подотчётные наличные. Не повторяйте начальный остаток или деньги от обмена.'}</p><CashForm key={form} action={form} report={report.id} accounts={cashAccounts} initialDate={form==='cash'?report.starts:today()} saved={close} cancel={()=>setForm(null)}/></> : <>
        {typeof form==='string' && ['exchange','topup','transfer'].includes(form) && <p>Это перемещение, не расход. Укажите фактические суммы без отдельной комиссии. Комиссию запишите отдельным расходом.</p>}
        <EntryForm key={typeof form==='string'?form:form.id} entry={typeof form==='string'?undefined:form} action={typeof form==='string'?form:form.kind==='issue'?'cash':form.kind==='move'?'transfer':form.kind==='refund'?'refund':form.kind==='return'?'return':'expense'} accounts={accounts} report={report.id} initialDate={today()} saved={close} cancel={()=>setForm(null)}/>
      </>}
    </Dialog>}
  </>
}
export default function AccountablePage({owner}:{owner:string}) {
  const lock=usePageLock()
  return <PageLock.Provider value={lock}><div className="ac-page"><h1><Briefcase strokeWidth={1.5}/>Подотчёт</h1><fieldset className="ac-controls" disabled={lock.busy} aria-label="Управление отчётами"><ReportList owner={owner}/></fieldset></div></PageLock.Provider>
}
function ReportList({owner}:{owner:string}) {
  const load=useCallback(()=>rows<Report>('ac_reports',owner),[owner]), {data,error,refresh}=useLoad(load)
  const [id,select]=useState(''), [creating,show]=useState(false), [deleting,setDeleting]=useState(false), [confirmation,setConfirmation]=useState('')
  const reports=data?.slice().sort((a,b)=>b.starts.localeCompare(a.starts)||a.title.localeCompare(b.title)), report=reports?.find(x=>x.id===id)??reports?.[0]
  const deletion=useAction()
  return <>
    {!reports ? <Waiting error={error} retry={refresh}/> : <>
      {reports.length>0 ? <div className="ac-report-picker"><label><span className="ac-sr-only">Текущий отчёт</span><select value={report?.id} onChange={e=>select(e.target.value)}>{reports.map(x=><option key={x.id} value={x.id}>{x.title} · {x.starts}</option>)}</select></label>
        <details className="ac-report-menu"><summary aria-label="Действия с отчётом"><MoreHorizontal size={22} strokeWidth={1.5}/></summary><div><button onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');show(true)}}>Новый отчёт</button><button className="ac-danger" onClick={e=>{e.currentTarget.closest('details')?.removeAttribute('open');setConfirmation('');setDeleting(true)}}>Удалить отчёт</button></div></details>
      </div> : <section className="ac-empty"><Briefcase size={36} strokeWidth={1.5}/><h2>Первый подотчёт</h2><p>Создайте отчёт для поездки или другой задачи. Затем внесите деньги на руках.</p><button className="ac-primary" onClick={()=>show(true)}>Создать отчёт</button></section>}
      {creating && <Dialog title="Новый отчёт" close={()=>show(false)}><ReportForm saved={newId=>{select(newId);show(false);refresh()}}/></Dialog>}
      {deleting && report && <Dialog title="Удалить отчёт?" close={()=>setDeleting(false)}><p>Все операции, счета и вложения отчёта «{report.title}» будут удалены без возможности восстановления.</p><form onSubmit={e=>{e.preventDefault();void deletion.run(async()=>{if(confirmation!==report.title) throw new Error('Название не совпало. Ничего не удалено.');await removeReport(owner,report);setDeleting(false);select('');refresh()})}}><label>Для подтверждения введите точное название: <strong>{report.title}</strong><input value={confirmation} onChange={e=>setConfirmation(e.target.value)} required autoComplete="off"/></label><div className="ac-line"><button type="button" onClick={()=>setDeleting(false)}>Назад, сохранить отчёт</button><button type="submit" className="ac-danger" disabled={confirmation!==report.title}>Удалить навсегда</button></div></form>
        {deletion.busy && <p role="status">Удаляем файлы и отчёт…</p>}{deletion.error && <p role="alert">{deletion.error}</p>}
      </Dialog>}
      {report && <Detail key={report.id} report={report} owner={owner}/>}
    </>}
  </>
}
