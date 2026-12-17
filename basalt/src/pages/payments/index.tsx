import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Briefcase, ChevronRight, CreditCard, Pencil, Plus, ReceiptText, Trash2 } from 'lucide-react'
import Dialog from '../accountable/Dialog'
import { PageLock, useAction, useLoad, usePageLock } from '../accountable/data'
import { accountName } from '../accountable/types'
import { deleteSubscription, loadPayments } from './data'
import { PaymentForm, SubscriptionForm } from './forms'
import { due, formatDate, formatUsd, monthlyCents, periodText } from './utils'
import type { Subscription } from './types'
import '../accountable/accountable.css'
import './payments.css'

type Form =
  | { kind: 'new' }
  | { kind: 'edit'; subscription: Subscription }
  | { kind: 'pay'; subscription: Subscription }
  | { kind: 'delete'; subscription: Subscription }
  | null

export default function PaymentsPage({ owner }: { owner: string }) {
  const lock = usePageLock()
  return <PageLock.Provider value={lock}><Workspace owner={owner} /></PageLock.Provider>
}

function Workspace({ owner }: { owner: string }) {
  const load = useCallback(() => loadPayments(owner), [owner])
  const { data, error, refresh } = useLoad(load)
  const [reportId, setReportId] = useState('')
  const [form, setForm] = useState<Form>(null)
  const deletion = useAction()

  if (!data) {
    return <div className="ac-page pay-page">
      <h1><CreditCard strokeWidth={1.5} />Оплаты</h1>
      {error ? <p role="alert">{error} <button onClick={refresh}>Повторить загрузку</button></p> : <p role="status">Загрузка…</p>}
    </div>
  }

  const reports = data.reports.slice().sort((a, b) => b.starts.localeCompare(a.starts) || a.title.localeCompare(b.title))
  const report = reports.find(item => item.id === reportId) ?? reports[0]
  const accounts = data.accounts
  const accountById = new Map(accounts.map(item => [item.id, item]))
  const cards = report
    ? accounts.filter(item => item.report_id === report.id && item.kind === 'card' && item.currency === 'USD')
    : []
  const subscriptions = report
    ? data.subscriptions
      .filter(item => item.report_id === report.id)
      .sort((a, b) => Number(b.active) - Number(a.active) || (a.next_payment ?? '9999').localeCompare(b.next_payment ?? '9999') || a.service.localeCompare(b.service, 'ru'))
    : []
  const payments = report
    ? data.payments
      .filter(item => item.report_id === report.id)
      .sort((a, b) => b.paid_at.localeCompare(a.paid_at) || b.created_at.localeCompare(a.created_at))
    : []
  const active = subscriptions.filter(item => item.active)
  const monthly = active.reduce((sum, item) => sum + monthlyCents(item), 0)
  const next = active
    .filter(item => item.next_payment)
    .sort((a, b) => (a.next_payment ?? '').localeCompare(b.next_payment ?? ''))[0]
  const paidTotal = payments.reduce((sum, item) => sum + item.amount_cents + item.fee_cents, 0)

  const groups = new Map<string, Subscription[]>()
  for (const subscription of subscriptions) {
    const key = subscription.email.trim().toLowerCase()
    const list = groups.get(key)
    if (list) list.push(subscription)
    else groups.set(key, [subscription])
  }
  const sortedGroups = Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0], 'ru'))

  return <div className="ac-page pay-page">
    <header className="pay-head">
      <div>
        <h1><CreditCard strokeWidth={1.5} />Оплаты</h1>
        <p>Подписки на почты, карты из подотчёта и комиссии</p>
      </div>
      <div className="pay-head-actions">
        <Link to="/accountable" className="pay-link">Подотчёт<ChevronRight size={16} strokeWidth={1.5} /></Link>
        <button className="ac-primary" onClick={() => setForm({ kind: 'new' })} disabled={!report}><Plus size={18} strokeWidth={1.5} />Добавить подписку</button>
      </div>
    </header>

    {!report && <section className="ac-empty">
      <Briefcase size={36} strokeWidth={1.5} />
      <h2>Сначала создайте подотчёт</h2>
      <p>Подписки привязываются к отчёту и карте в долларах. Создайте отчёт в разделе «Подотчёт».</p>
      <Link to="/accountable" className="pay-empty-link">Перейти в подотчёт</Link>
    </section>}

    {report && <>
      <div className="ac-report-picker">
        <label><span className="ac-sr-only">Текущий подотчёт</span><select value={report.id} onChange={event => setReportId(event.target.value)}>
          {reports.map(item => <option key={item.id} value={item.id}>{item.title} · {item.starts}</option>)}
        </select></label>
      </div>

      <div className="pay-kpis">
        <article className="pay-kpi"><small>В месяц</small><strong>{formatUsd(monthly)}</strong><span>{active.length} активных подписок</span></article>
        <article className="pay-kpi"><small>Ближайший платёж</small><strong>{next ? formatUsd(next.amount_cents) : '—'}</strong><span>{next ? `${next.service} · ${due(next.next_payment).text}` : 'Нет дат оплаты'}</span></article>
        <article className="pay-kpi"><small>Оплачено</small><strong>{formatUsd(paidTotal)}</strong><span>{payments.length} платежей с комиссиями</span></article>
      </div>

      {cards.length === 0 && <div className="pay-alert">
        <AlertTriangle size={18} strokeWidth={1.5} />
        <span>В подотчёте нет карты в USD. <Link to="/accountable">Добавьте карту</Link> в разделе «Ещё» → «Добавить счёт».</span>
      </div>}

      <section className="pay-section">
        <div className="ac-section-head"><h2>Подписки</h2><small>{subscriptions.length}</small></div>
        {subscriptions.length === 0
          ? <div className="pay-empty">
            <ReceiptText size={32} strokeWidth={1.5} />
            <h3>Пока нет подписок</h3>
            <p>Добавьте почту, сервис, тариф и карту в USD. Claude, ChatGPT, Cursor и Antigravity уже есть в подсказках.</p>
            <button className="ac-primary" onClick={() => setForm({ kind: 'new' })}><Plus size={18} strokeWidth={1.5} />Добавить подписку</button>
          </div>
          : <div className="pay-groups">{sortedGroups.map(([email, items]) => <div className="pay-group" key={email}>
            <div className="pay-group-head">
              <h3>{email}</h3>
              <small>{formatUsd(items.reduce((sum, item) => sum + monthlyCents(item), 0))} / мес</small>
            </div>
            <div className="pay-subs">{items.map(subscription => {
              const card = accountById.get(subscription.account_id)
              const state = due(subscription.next_payment)
              return <article className={`pay-sub${subscription.active ? '' : ' is-off'}`} key={subscription.id}>
                <div className="pay-sub-main">
                  <div className="pay-sub-title">
                    <strong>{subscription.service}</strong>
                    {subscription.plan && <span>{subscription.plan}</span>}
                    {!subscription.active && <em>выключена</em>}
                  </div>
                  <small>{periodText(subscription.period)} · <span className={`pay-due pay-due-${state.tone}`}>{state.text}</span></small>
                  <small>{card ? accountName(card) : 'Карта не найдена'}{subscription.note ? ` · ${subscription.note}` : ''}</small>
                </div>
                <div className="pay-sub-side">
                  <strong>{formatUsd(subscription.amount_cents)}</strong>
                  <small>{subscription.period === 'yearly' ? 'в год' : subscription.period === 'monthly' ? 'в месяц' : 'разово'}</small>
                </div>
                <div className="pay-sub-actions">
                  <button className="ac-primary" disabled={!subscription.active || !card} onClick={() => setForm({ kind: 'pay', subscription })}>Оплатить</button>
                  <button className="ac-icon" aria-label="Изменить подписку" onClick={() => setForm({ kind: 'edit', subscription })}><Pencil size={18} strokeWidth={1.5} /></button>
                  <button className="ac-icon ac-danger" aria-label="Удалить подписку" onClick={() => setForm({ kind: 'delete', subscription })}><Trash2 size={18} strokeWidth={1.5} /></button>
                </div>
              </article>
            })}</div>
          </div>)}</div>}
      </section>

      <section className="pay-section">
        <div className="ac-section-head"><h2>История платежей</h2><small>{payments.length}</small></div>
        {payments.length === 0
          ? <p className="pay-muted">Платежи появятся здесь после первой оплаты.</p>
          : <div className="pay-history">{payments.map(payment => {
            const card = accountById.get(payment.account_id)
            return <article className="pay-history-row" key={payment.id}>
              <div className="pay-history-main">
                <strong>{payment.service}{payment.plan ? ` ${payment.plan}` : ''}</strong>
                <small>{payment.email} · {formatDate(payment.paid_at)}</small>
                <small>{card ? accountName(card) : 'Карта удалена'}{payment.note ? ` · ${payment.note}` : ''}</small>
              </div>
              <div className="pay-history-money">
                <strong>{formatUsd(payment.amount_cents + payment.fee_cents)}</strong>
                <small>{payment.fee_cents > 0 ? `${formatUsd(payment.amount_cents)} + комиссия ${formatUsd(payment.fee_cents)}` : 'без комиссии'}</small>
              </div>
            </article>
          })}</div>}
      </section>
    </>}

    {form?.kind === 'new' && report && <Dialog title="Новая подписка" close={() => setForm(null)}>
      <SubscriptionForm owner={owner} initialReportId={report.id} reports={reports} accounts={accounts}
        saved={() => { setForm(null); refresh() }} cancel={() => setForm(null)} />
    </Dialog>}

    {form?.kind === 'edit' && <Dialog title="Изменить подписку" close={() => setForm(null)}>
      <SubscriptionForm owner={owner} subscription={form.subscription} initialReportId={form.subscription.report_id}
        reports={reports} accounts={accounts} saved={() => { setForm(null); refresh() }} cancel={() => setForm(null)} />
    </Dialog>}

    {form?.kind === 'pay' && <Dialog title="Оплатить подписку" close={() => setForm(null)}>
      <PaymentForm subscription={form.subscription} account={accountById.get(form.subscription.account_id)}
        report={reports.find(item => item.id === form.subscription.report_id)}
        saved={() => { setForm(null); refresh() }} cancel={() => setForm(null)} />
    </Dialog>}

    {form?.kind === 'delete' && <Dialog title="Удалить подписку?" close={() => setForm(null)}>
      <p>Подписка «{form.subscription.service}{form.subscription.plan ? ` ${form.subscription.plan}` : ''}» для {form.subscription.email} будет удалена. История платежей в подотчёте сохранится.</p>
      <div className="ac-line">
        <button type="button" onClick={() => setForm(null)}>Отмена</button>
        <button type="button" className="ac-danger" disabled={deletion.busy} onClick={() => void deletion.run(async () => {
          await deleteSubscription(owner, form.subscription.id)
          setForm(null)
          refresh()
        })}>Удалить</button>
      </div>
      {deletion.busy && <p role="status">Удаляем…</p>}
      {deletion.error && <p role="alert">{deletion.error}</p>}
    </Dialog>}
  </div>
}
