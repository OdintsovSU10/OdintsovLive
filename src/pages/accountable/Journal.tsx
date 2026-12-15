import { useState } from 'react'
import { ArrowDownUp, Coins, CreditCard, Receipt, RotateCcw, Send, Wallet, type LucideIcon } from 'lucide-react'
import EntryDetail from './EntryDetail'
import { exchangeRate, formatMoney, summarize } from './ledger.mjs'
import { groupByDay } from './journal-view.mjs'
import { accountName, labels, today, type Account, type Entry } from './types'

export function Totals({ values }: { values: Record<string, bigint> }) {
  const pairs = Object.entries(values).sort(([a], [b]) => a.localeCompare(b))
  return pairs.length ? <ul className="ac-totals">{pairs.map(([c, v]) => <li key={c}><strong>{formatMoney(v, c)}</strong> <span>{c}</span></li>)}</ul> : <p className="ac-muted">Нет операций</p>
}

const icons: Record<string, { Icon: LucideIcon; tone: string }> = {
  issue: { Icon: Wallet, tone: 'in' },
  move: { Icon: ArrowDownUp, tone: 'move' },
  payment: { Icon: Receipt, tone: 'out' },
  external: { Icon: Send, tone: 'out' },
  fee: { Icon: Coins, tone: 'fee' },
  refund: { Icon: RotateCcw, tone: 'in' },
  return: { Icon: CreditCard, tone: 'out' },
}

export default function Journal({ entries, accounts, owner, report, refresh }: {
  entries: Entry[]; accounts: Account[]; owner: string; report: string; refresh: () => void;
}) {
  const [month, setMonth] = useState(''), [selected, setSelected] = useState<Entry | null>(null)
  const names = new Map(accounts.map(x => [x.id, accountName(x)]))
  const monthly = summarize(entries, month).monthly
  const visible = entries.filter(x => x.dated.startsWith(month))
  const days = groupByDay(visible, today())
  return <section className="ac-journal" aria-label="Журнал операций">
    <div className="ac-section-head"><h2>Журнал</h2><label><span className="ac-sr-only">Месяц журнала</span><select value={month} onChange={e => setMonth(e.target.value)}><option value="">Весь период</option>
      {Array.from(new Set([...entries.map(x => x.dated.slice(0, 7)), ...(month ? [month] : [])])).sort().reverse().map(m => <option key={m} value={m}>{new Intl.DateTimeFormat('ru', { month: 'long', year: 'numeric' }).format(new Date(`${m}-01T12:00:00`))}</option>)}
    </select></label></div>
    <div className="ac-monthly"><h3>Чистые расходы · {month || 'весь период'}</h3><Totals values={monthly} /></div>
    {!visible.length && <div className="ac-journal-empty"><h3>Пока нет операций</h3><p>Выберите другой месяц или добавьте первую запись.</p></div>}
    {days.map(day => <div className="ac-day" key={day.date}>
      <div className="ac-day-head"><h3>{day.label}</h3><div className="ac-day-totals">{Object.entries(day.totals).filter(([, v]) => v !== 0n).map(([c, v]) =>
        <span key={c}>{v > 0n ? '−' : '+'}{formatMoney(v > 0n ? v : -v, c)} {c}</span>)}</div></div>
      {day.rows.map(x => {
        const { Icon, tone } = icons[x.kind] ?? { Icon: Receipt, tone: 'out' }
        const title = x.note || labels[x.kind]
        const accountPart = `${names.get(x.account_id) ?? x.currency}${x.other_id ? ` → ${names.get(x.other_id) ?? x.other_currency}` : ''}`
        const subtitle = x.note ? `${labels[x.kind]} · ${accountPart}` : accountPart
        const rate = exchangeRate(x)
        return <button className="ac-operation" key={x.id} onClick={() => setSelected(x)}>
          <span className={`ac-op-icon ac-op-${tone}`}><Icon size={22} strokeWidth={1.5} /></span>
          <span className="ac-op-main"><strong>{title}</strong><small>{subtitle}</small></span>
          <span className="ac-op-amount"><strong>{['issue', 'refund'].includes(x.kind) ? '+' : '−'}{formatMoney(x.amount, x.currency)} {x.currency}</strong>
            {x.other_currency && x.received !== null && <small>+{formatMoney(x.received, x.other_currency)} {x.other_currency}</small>}
            {rate && <small className="ac-op-rate">{rate.short}</small>}</span>
        </button>
      })}
    </div>)}
    {selected && <EntryDetail entry={selected} accounts={accounts} report={report} owner={owner} close={() => setSelected(null)} refresh={refresh} />}
  </section>
}
