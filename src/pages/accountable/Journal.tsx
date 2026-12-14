import { useState } from 'react'
import { ChevronDown, Paperclip, Pencil, Trash2 } from 'lucide-react'
import Dialog from './Dialog'
import Receipts from './Receipts'
import { removeEntry, useAction } from './data'
import { formatMoney } from './ledger.mjs'
import { accountName, labels, type Account, type Entry } from './types'

export function Totals({values}:{values:Record<string,bigint>}) {
  const pairs=Object.entries(values).sort(([a],[b])=>a.localeCompare(b))
  return pairs.length ? <ul className="ac-totals">{pairs.map(([c,v])=><li key={c}><strong>{formatMoney(v,c)}</strong> <span>{c}</span></li>)}</ul> : <p className="ac-muted">Нет операций</p>
}

export default function Journal({entries,accounts,owner,month,setMonth,monthly,edit,refresh}:{
  entries:Entry[];accounts:Account[];owner:string;month:string;setMonth:(value:string)=>void;
  monthly:Record<string,bigint>;edit:(entry:Entry)=>void;refresh:()=>void;
}) {
  const [receipts,open]=useState(''), [removing,remove]=useState<Entry|null>(null), action=useAction()
  const names=new Map(accounts.map(x=>[x.id,accountName(x)]))
  const visible=entries.filter(x=>x.dated.startsWith(month)).sort((a,b)=>b.dated.localeCompare(a.dated)||a.id.localeCompare(b.id))
  return <section className="ac-journal" aria-label="Журнал операций">
    <div className="ac-section-head"><h2>Журнал</h2><label><span className="ac-sr-only">Месяц журнала</span><select value={month} onChange={e=>{setMonth(e.target.value);open('')}}><option value="">Весь период</option>
      {Array.from(new Set([...entries.map(x=>x.dated.slice(0,7)),...(month?[month]:[])])).sort().reverse().map(m=><option key={m} value={m}>{new Intl.DateTimeFormat('ru',{month:'long',year:'numeric'}).format(new Date(`${m}-01T12:00:00`))}</option>)}
    </select></label></div>
    <div className="ac-monthly"><h3>Чистые расходы · {month||'весь период'}</h3><Totals values={monthly}/><p>За вычетом возвратов покупок, с комиссиями. Обмены и пополнения — не расходы.</p></div>
    {!visible.length && <div className="ac-journal-empty"><h3>Пока нет операций</h3><p>Выберите другой месяц или добавьте первую запись.</p></div>}
    {visible.map(x=><details className="ac-entry" key={x.id}>
      <summary><span className="ac-entry-date">{new Intl.DateTimeFormat('ru',{day:'numeric',month:'short',year:'numeric'}).format(new Date(`${x.dated}T12:00:00`))}</span>
        <span className="ac-entry-kind">{labels[x.kind]}</span><strong className="ac-entry-amount">{['issue','refund'].includes(x.kind)?'+':'−'}{formatMoney(x.amount,x.currency)} {x.currency}
          {x.other_currency && x.received!==null && <span>+{formatMoney(x.received,x.other_currency)} {x.other_currency}</span>}</strong>
        <span className="ac-entry-account">{names.get(x.account_id)??x.currency}{x.other_id && <> → {names.get(x.other_id)??x.other_currency}</>}</span>
        {x.note && <span className="ac-entry-note">{x.note}</span>}
        <span className="ac-entry-disclosure">Подробности <ChevronDown size={16} strokeWidth={1.5}/></span>
      </summary>
      <div className="ac-entry-detail"><div className="ac-line">
        <button onClick={()=>edit(x)}><Pencil size={16} strokeWidth={1.5}/>Исправить</button>
        <button aria-expanded={receipts===x.id} onClick={()=>open(receipts===x.id?'':x.id)}><Paperclip size={16} strokeWidth={1.5}/>Вложения</button>
        <button className="ac-danger" onClick={()=>remove(x)}><Trash2 size={16} strokeWidth={1.5}/>Удалить</button>
      </div>{receipts===x.id && <Receipts prefix={`${owner}/${x.id}`}/>}</div>
    </details>)}
    <footer className="ac-journal-foot">{visible.length} записей · Нажмите запись для действий и вложений</footer>
    {removing && <Dialog title="Удалить операцию?" close={()=>remove(null)}><p>Операция и все её вложения будут удалены без возможности восстановления. Остатки и итоги изменятся.</p><p><strong>{labels[removing.kind]} · {formatMoney(removing.amount,removing.currency)} {removing.currency}</strong></p>
      <div className="ac-line"><button onClick={()=>remove(null)}>Назад</button><button className="ac-danger" onClick={()=>void action.run(async()=>{await removeEntry(owner,removing.id);remove(null);refresh()})}>Удалить операцию</button></div>
      {action.busy && <p role="status">Удаляем операцию и вложения…</p>}{action.error && <p role="alert">{action.error}</p>}
    </Dialog>}
  </section>
}
