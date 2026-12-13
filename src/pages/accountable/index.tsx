import { useCallback, useState } from 'react'
import { Briefcase, Paperclip } from 'lucide-react'
import { ReportForm, AccountForm, EntryForm, CashForm } from './Forms'
import Receipts from './Receipts'
import { rows, removeEntry, removeReport, PageLock, usePageLock, useAction, useLoad } from './data'
import { decimal, summarize } from './ledger.mjs'
import { entryActions, type EntryAction } from './entry-options.mjs'
import { labels, accountName, today, type Account, type Report, type Entry } from './types'
import './accountable.css'

function Waiting({error,retry}:{error:string;retry:()=>void}) {
  return error ? <p role="alert">{error} <button onClick={retry}>Повторить загрузку</button></p> : <p role="status">Загрузка…</p>
}
function Totals({values}:{values:Record<string,bigint>}) {
  const pairs=Object.entries(values).sort(([a],[b])=>a.localeCompare(b))
  return pairs.length ? <ul>{pairs.map(([c,v])=><li key={c}>{decimal(v,c)} {c}</li>)}</ul> : <p>Нет операций</p>
}
function Detail({report,owner}:{report:Report;owner:string}) {
  const load=useCallback(()=>Promise.all([rows<Account>('ac_accounts',owner,report.id),rows<Entry>('ac_entries',owner,report.id)]),[owner,report.id])
  const {data,error,refresh}=useLoad(load), action=useAction()
  const [form,setForm]=useState<Entry|EntryAction|null>(null), [receipts,open]=useState(''), [month,setMonth]=useState('')
  const [addingAccount,showAccount]=useState(false)
  if (!data) return <Waiting error={error} retry={refresh}/>
  const [accounts,entries]=data, totals=summarize(entries,month)
  const names=new Map(accounts.map(x=>[x.id,accountName(x)]))
  const visible=entries.filter(x=>x.dated.startsWith(month)).sort((a,b)=>b.dated.localeCompare(a.dated)||a.id.localeCompare(b.id))
  const close=()=>{setForm(null);refresh()}
  const cashAccounts=accounts.filter(x=>x.kind==='cash')
  const buttons=(actions:EntryAction[])=><div className="ac-line">{actions.map(action=><button key={action} disabled={!!form || (!accounts.length && action!=='cash' && action!=='receipt')} onClick={()=>setForm(action)}>{entryActions[action].title}</button>)}</div>
  const newForm=(actions:EntryAction[])=>typeof form==='string' && actions.includes(form) && <EntryForm key={form} action={form} accounts={accounts} report={report.id}
    initialDate={today()} saved={close} cancel={()=>setForm(null)}/>
  return <>
    <header><h2>{report.title}</h2><p>{report.purpose}</p><small>{report.starts} — {report.ends??'без даты окончания'}</small></header>
    <section><h2>Итоги отчёта</h2><div className="ac-grid">{([
      ['Полученные средства',totals.issued],['Расходы за вычетом возвратов',totals.spending],['Возвращено выдавшему',totals.returned],['Остатки',totals.remaining],
    ] as const).map(([title,values])=><div key={title}><h3>{title}</h3><Totals values={values}/></div>)}</div></section>
    <section id="ac-accounts"><h2>Счета</h2>{!accounts.length && <p>Счетов пока нет. Первый наличный счёт можно создать при вводе денег на руках.</p>}
      <ul>{accounts.map(x=><li key={x.id}>{accountName(x)} · {x.kind==='card'?'Карта':'Наличные'} {x.country} — <strong>{decimal(totals.balances[x.id]??0n,x.currency)} {x.currency}</strong></li>)}</ul>
      <button onClick={()=>showAccount(!addingAccount)}>{addingAccount?'Скрыть форму':'Добавить счёт'}</button>
      {addingAccount && <AccountForm report={report.id} saved={()=>{showAccount(false);refresh()}}/>}</section>
    <section><h2>Деньги на руках / поступления</h2>
      <p>Внесите наличные на дату начала учёта. Позже здесь можно добавить полученные суммы. Укажите фактическую дату остатка или получения для каждой валюты. Не добавляйте повторно деньги, уже записанные в журнале.</p>
      {buttons(['cash','receipt'])}{(form==='cash' || form==='receipt') && <CashForm key={form} action={form} report={report.id} accounts={cashAccounts} initialDate={form==='cash'?report.starts:today()} saved={close} cancel={()=>setForm(null)}/>}
    </section>
    <section><h2>Обмен и пополнение</h2><p>Обмен и пополнение своих счетов — перемещения, не расходы. Вводите сумму списания без отдельно учтённой комиссии; комиссию запишите отдельно в расходах.</p>
      {buttons(['exchange','topup','transfer'])}{newForm(['exchange','topup','transfer'])}
    </section>
    <section><h2>Расходы</h2><p>Оплата покупки, перевод получателю или комиссия.</p>
      {buttons(['expense'])}{newForm(['expense'])}
      <details><summary>Возвраты: покупка или остаток средств</summary><p>Возврат покупки уменьшает расходы. Возврат остатка — передача неиспользованных денег выдавшему.</p>
        {buttons(['refund','return'])}{newForm(['refund','return'])}
      </details>
    </section>
    <section><h2>Журнал операций</h2>
      <label>Период журнала<select disabled={!!form} value={month} onChange={e=>{setMonth(e.target.value);open('')}}><option value="">Все месяцы</option>
        {Array.from(new Set([...entries.map(x=>x.dated.slice(0,7)),...(month?[month]:[])])).sort().reverse().map(m=><option key={m}>{m}</option>)}
      </select></label><h3>Чистые расходы за {month||'весь период'}</h3><Totals values={totals.monthly}/>
      {action.error && <p role="alert">{action.error}</p>}{action.busy && <p role="status">Удаление…</p>}
      {!visible.length && <p>За этот период записей нет.</p>}
      {visible.map(x=><article key={x.id}><small>{x.dated}</small><h3>{labels[x.kind]}</h3>
        <p>{names.get(x.account_id)}: <strong>{decimal(x.amount,x.currency)} {x.currency}</strong>
          {x.other_id && x.other_currency && x.received!==null && <> → {names.get(x.other_id)}: <strong>{decimal(x.received,x.other_currency)} {x.other_currency}</strong></>}</p>
        {x.note && <p>{x.note}</p>}<div className="ac-line">
          <button disabled={action.busy || !!form} onClick={()=>setForm(x)}>Исправить</button>
          <button disabled={action.busy || !!form || receipts===x.id} onClick={()=>{if(confirm('Удалить операцию вместе с подтверждениями?')) void action.run(async()=>{await removeEntry(owner,x.id);refresh()})}}>Удалить</button>
          <button disabled={action.busy} aria-expanded={receipts===x.id} onClick={()=>open(receipts===x.id?'':x.id)}><Paperclip size={16} strokeWidth={1.5}/> Вложения</button>
        </div>{form && typeof form!=='string' && form.id===x.id && <EntryForm entry={x} action={x.kind==='issue'?'cash':x.kind==='move'?'transfer':x.kind==='refund'?'refund':x.kind==='return'?'return':'expense'} accounts={accounts} report={report.id} saved={close} cancel={()=>setForm(null)}/>}
        {receipts===x.id && <Receipts prefix={`${owner}/${x.id}`}/>}</article>)}
    </section></>
}
export default function AccountablePage({owner}:{owner:string}) {
  const lock=usePageLock()
  return <PageLock.Provider value={lock}><div className="ac-page"><h1><Briefcase strokeWidth={1.5}/> Подотчёт</h1><fieldset className="ac-controls" disabled={lock.busy} aria-label="Управление отчётами"><ReportList owner={owner}/></fieldset></div></PageLock.Provider>
}
function ReportList({owner}:{owner:string}) {
  const load=useCallback(()=>rows<Report>('ac_reports',owner),[owner]), {data,error,refresh}=useLoad(load)
  const [id,select]=useState(''), [creating,show]=useState(false)
  const reports=data?.slice().sort((a,b)=>b.starts.localeCompare(a.starts)||a.title.localeCompare(b.title)), report=reports?.find(x=>x.id===id)??reports?.[0]
  const deletion=useAction()
  return <>
    {!reports ? <Waiting error={error} retry={refresh}/> : <><section><h2>Мои отчёты</h2><div className="ac-line">
      {reports.length>0 && <label>Отчёт<select value={report?.id} onChange={e=>select(e.target.value)}>{reports.map(x=><option key={x.id} value={x.id}>{x.title} · {x.starts}</option>)}</select></label>}
      {reports.length>0 && <button onClick={()=>show(!creating)}>{creating?'Скрыть форму':'Новый отчёт'}</button>}
      {report && <button onClick={()=>{const title=window.prompt(`Удалить отчёт «${report.title}»? Все его операции, счета и файлы будут удалены без возможности восстановления. Для подтверждения введите точное название отчёта:`)
        if(title===null) return
        void deletion.run(async()=>{if(title!==report.title) throw new Error('Название не совпало. Ничего не удалено.'); await removeReport(owner,report);select('');refresh()})}}>Удалить отчёт</button>}</div>
      {deletion.busy && <p role="status">Удаляем файлы и отчёт…</p>}{deletion.error && <p role="alert">{deletion.error} <button onClick={refresh}>Обновить список</button></p>}
      {(creating || !reports.length) && <ReportForm saved={newId=>{select(newId);show(false);refresh()}}/>}</section>
      {report && <Detail key={report.id} report={report} owner={owner}/>}</>}
  </>
}
