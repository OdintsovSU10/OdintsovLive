import { useState, type InputHTMLAttributes } from 'react'
import { ClearableInput } from '../../components/ui/ClearableInput'
import { supabase } from '../../lib/supabase'
import { currencies, decimal, minor } from './ledger.mjs'
import { useAction } from './data'
import { entryActions, sourceAccounts, targetAccounts, type EntryAction } from './entry-options.mjs'
import { accountName, labels, today, type Account, type Entry, type Kind } from './types'

function Field({label,initial='',...props}:InputHTMLAttributes<HTMLInputElement> & {label:string;initial?:string}) {
  const [text,set]=useState(initial)
  return <label>{label}<ClearableInput {...props} value={text} onChange={e=>set(e.target.value)} onClear={()=>set('')} clearLabel={`Очистить: ${label}`}/></label>
}
function value(form: FormData,key: string) {return String(form.get(key)??'').trim()}
function Feedback({busy,error}:{busy:boolean;error:string}) {
  return <>{busy && <span role="status">Сохранение…</span>}{error && <span role="alert">{error}</span>}</>
}
export function ReportForm({saved}:{saved:(id:string)=>void}) {
  const a=useAction()
  return <form onSubmit={e=>{e.preventDefault(); const f=new FormData(e.currentTarget); void a.run(async()=>{
    if(value(f,'ends') && value(f,'ends')<value(f,'starts')) throw new Error('Окончание не может быть раньше начала')
    const {data,error}=await supabase.from('ac_reports').insert({title:value(f,'title'),purpose:value(f,'purpose'),starts:value(f,'starts'),ends:value(f,'ends')||null}).select('id').single()
    if(error) throw error; saved(data.id)
  })}}><fieldset disabled={a.busy}><legend>Новый отчёт</legend>
    <Field label="Название" name="title" maxLength={150} required/><Field label="Назначение" name="purpose"/>
    <Field label="Начало" type="date" name="starts" initial={today()} required/><Field label="Окончание" type="date" name="ends"/>
    <button>Создать отчёт</button></fieldset><Feedback {...a}/></form>
}
export function AccountForm({report,saved}:{report:string;saved:()=>void}) {
  const a=useAction(), [card,setCard]=useState(false)
  return <form onSubmit={e=>{e.preventDefault(); const f=new FormData(e.currentTarget); void a.run(async()=>{
    if(value(f,'title').replace(/\D/g,'').length>4) throw new Error('Не указывайте номер карты в названии счёта')
    const {error}=await supabase.from('ac_accounts').insert({report_id:report,title:value(f,'title'),kind:card?'card':'cash',country:value(f,'country')||null,last4:card?value(f,'last4'):null,currency:value(f,'currency')}); if(error) throw error; saved()
  })}}><fieldset disabled={a.busy}><legend>Новый счёт</legend>
    <label>Тип<select value={card?'card':'cash'} onChange={e=>setCard(e.target.value==='card')}><option value="cash">Наличные</option><option value="card">Карта</option></select></label>
    <Field label="Название без номера карты" name="title" required maxLength={100}/><label>Валюта<select name="currency">{currencies.map(c=><option key={c}>{c}</option>)}</select></label>
    {card && <><Field label="Страна (необязательно)" name="country" maxLength={80}/><Field label="Последние 4 цифры" name="last4" maxLength={4} pattern="[0-9]{4}" inputMode="numeric" required autoComplete="off"/></>}
    <button>Добавить счёт</button></fieldset><Feedback {...a}/></form>
}
export function CashForm({report,accounts,action,initialDate,saved,cancel}:{report:string;accounts:Account[];action:'cash'|'receipt';initialDate:string;saved:()=>void;cancel:()=>void}) {
  const a=useAction(), [entry]=useState(()=>crypto.randomUUID())
  const [currency,setCurrency]=useState(accounts[0]?.currency??currencies[0])
  const [choice,choose]=useState(accounts[0]?.id??'')
  const available=accounts.filter(x=>x.currency===currency)
  return <form onSubmit={e=>{e.preventDefault(); const f=new FormData(e.currentTarget); void a.run(async()=>{
    const title=choice?null:value(f,'title')
    if(title!==null && (!title || title.replace(/\D/g,'').length>4)) throw new Error('Проверьте название счёта: не указывайте номер карты')
    const {data,error}=await supabase.rpc('ac_add_cash',{p_report:report,p_entry:entry,p_account:choice||null,p_title:title,
      p_currency:currency,p_amount:minor(value(f,'amount'),currency),p_dated:value(f,'dated'),p_note:value(f,'note')})
    if(error) throw error
    if(data!==entry) throw new Error('Запись не подтверждена. Проверьте журнал')
    saved()
  })}}><fieldset disabled={a.busy}><legend>{entryActions[action].title}</legend>
    <label>Валюта<select value={currency} onChange={e=>{const c=e.target.value;setCurrency(c);choose(accounts.find(x=>x.currency===c)?.id??'')}}>{currencies.map(c=><option key={c}>{c}</option>)}</select></label>
    <label>Наличный счёт<select value={choice} onChange={e=>choose(e.target.value)}>{available.map(x=><option key={x.id} value={x.id}>{accountName(x)}</option>)}<option value="">Новый счёт</option></select></label>
    {!choice && <><Field label="Название наличного счёта" name="title" initial="Наличные" required maxLength={100}/><small>Если в этой валюте есть наличный счёт с таким названием, сумма поступит на него.</small></>}
    <Field label={`Сумма, ${currency}`} name="amount" inputMode="decimal" required/><Field label="Дата" name="dated" type="date" initial={initialDate} required/>
    <Field label="Примечание" name="note"/><button>Сохранить</button><button type="button" onClick={cancel}>Отмена</button></fieldset><Feedback {...a}/></form>
}
export function EntryForm({report,accounts,entry,action='expense',initialDate,saved,cancel}:{report:string;accounts:Account[];entry?:Entry;action?:EntryAction;initialDate?:string;saved:()=>void;cancel:()=>void}) {
  const a=useAction(), options=entryActions[action], sources=sourceAccounts(accounts,action,entry?.account_id)
  const [kind,setKind]=useState<Kind>(entry?.kind??options.kinds[0]), [id,setId]=useState(entry?.account_id??sources[0]?.id??'')
  const [other,setOther]=useState(entry?.other_id??''), account=sources.find(x=>x.id===id)
  const targets=targetAccounts(accounts,action,id), target=targets.find(x=>x.id===other)
  const moving=kind==='move', exchange=moving && target && target.currency!==account?.currency
  if (!account) return <p role="alert">Нет подходящего счёта. Добавьте {['cash','receipt'].includes(action)?'наличный ':''}счёт в разделе «Счета». <button type="button" onClick={cancel}>Закрыть</button></p>
  return <form onSubmit={e=>{e.preventDefault(); const f=new FormData(e.currentTarget); void a.run(async()=>{
    if (entry ? kind!==entry.kind : !options.kinds.includes(kind)) throw new Error('Недопустимый вид операции')
    if(moving && !target) throw new Error('Выберите другой счёт')
    const amount=minor(value(f,'amount'),account.currency)
    const destination=moving?target:null
    const payload={kind,dated:value(f,'dated'),note:value(f,'note'),account_id:id,currency:account.currency,amount,
      other_id:destination?.id??null,other_currency:destination?.currency??null,
      received:destination?(destination.currency===account.currency?amount:minor(value(f,'received'),destination.currency)):null}
    const query=entry?supabase.from('ac_entries').update(payload).eq('id',entry.id):supabase.from('ac_entries').insert({...payload,report_id:report})
    const {error}=await query.select('id').single(); if(error) throw error; saved()
  })}}><fieldset disabled={a.busy}><legend>{entry?`Исправить: ${labels[entry.kind]}`:options.title}</legend>
    {!entry && options.kinds.length>1 && <label>Вид расхода<select value={kind} onChange={e=>setKind(e.target.value as Kind)}>{options.kinds.map(v=><option value={v} key={v}>{labels[v]}</option>)}</select></label>}
    {kind==='issue' && <p className="ac-form-help">Запишите уже имеющиеся или дополнительно полученные деньги один раз, на дату фактического остатка / получения. Это не новая выдача и не обмен. Старые зачисления на карту сохраняются как полученные средства.</p>}
    <Field label="Дата" type="date" name="dated" required initial={entry?.dated??initialDate??today()}/>
    <label>{['issue','refund'].includes(kind)?'Зачислить на':'Списать со счёта'}<select value={id} onChange={e=>{setId(e.target.value);setOther('')}}>{sources.map(x=><option key={x.id} value={x.id}>{accountName(x)}</option>)}</select></label>
    <Field label={`Сумма, ${account.currency}`} name="amount" inputMode="decimal" required initial={entry?decimal(entry.amount,entry.currency):''}/>
    {moving && <><label>{action==='topup'?'На свою карту':'На свой счёт'}<select value={target?.id??''} onChange={e=>setOther(e.target.value)} required><option value="">Выберите счёт</option>{targets.map(x=><option key={x.id} value={x.id}>{accountName(x)}</option>)}</select></label>
      {!targets.length && <p className="ac-form-help">{action==='topup'?'Добавьте карту':action==='exchange'?'Добавьте счёт в другой валюте':'Добавьте другой счёт'} в разделе «Счета» или выберите другой счёт списания.</p>}</>}
    {exchange && <Field label={`Зачислено, ${target.currency}`} name="received" inputMode="decimal" required initial={entry?.received && entry.other_currency ? decimal(entry.received,entry.other_currency):''}/>}
    <Field label={kind==='external'?'Получатель / примечание':'Примечание'} name="note" initial={entry?.note} required={kind==='external'}/>
    <button>Сохранить</button><button type="button" onClick={cancel}>Отмена</button></fieldset><Feedback {...a}/></form>
}
