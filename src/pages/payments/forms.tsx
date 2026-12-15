import { useId, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAction } from '../accountable/data'
import { accountName, type Account, type Report } from '../accountable/types'
import { parseUsd, periodText, todayIso, usdInput } from './utils'
import { servicePresets, type PaymentPeriod, type Subscription } from './types'

function text(form: FormData, key: string): string {
  return String(form.get(key) ?? '').trim()
}

export function SubscriptionForm({ owner, subscription, initialReportId, reports, accounts, saved, cancel }: {
  owner: string
  subscription?: Subscription
  initialReportId: string
  reports: Report[]
  accounts: Account[]
  saved: () => void
  cancel: () => void
}) {
  const action = useAction()
  const formId = useId()
  const [report, setReport] = useState(subscription?.report_id ?? initialReportId)
  const [account, setAccount] = useState(subscription?.account_id ?? '')
  const [service, setService] = useState(subscription?.service ?? '')
  const [period, setPeriod] = useState<PaymentPeriod>(subscription?.period ?? 'monthly')
  const [active, setActive] = useState(subscription?.active ?? true)

  const cards = accounts.filter(item => item.report_id === report && item.kind === 'card' && item.currency === 'USD')
  const card = cards.find(item => item.id === account) ?? cards[0]
  const plans = servicePresets.find(item => item.name.toLowerCase() === service.trim().toLowerCase())?.plans ?? []

  return <form onSubmit={event => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    void action.run(async () => {
      if (!card) throw new Error('В этом подотчёте нет карты в USD. Добавьте карту в подотчёте.')
      const payload = {
        owner,
        report_id: report,
        account_id: card.id,
        currency: 'USD',
        email: text(data, 'email'),
        service: text(data, 'service'),
        plan: text(data, 'plan'),
        amount_cents: parseUsd(text(data, 'amount')),
        period,
        next_payment: text(data, 'next_payment') || null,
        active,
        note: text(data, 'note'),
        updated_at: new Date().toISOString()
      }
      const query = subscription
        ? supabase.from('pay_subscriptions').update(payload).eq('id', subscription.id).eq('owner', owner)
        : supabase.from('pay_subscriptions').insert(payload)
      const { error } = await query
      if (error) throw error
      saved()
    })
  }}>
    <fieldset disabled={action.busy}>
      <legend>{subscription ? 'Изменить подписку' : 'Новая подписка'}</legend>
      <label>Почта<input name="email" type="email" required maxLength={254} defaultValue={subscription?.email ?? ''} autoComplete="email" /></label>
      <label>Сервис<input name="service" required maxLength={80} list={`${formId}-services`} value={service} onChange={event => setService(event.target.value)} placeholder="Claude, ChatGPT, Cursor…" />
        <datalist id={`${formId}-services`}>{servicePresets.map(item => <option key={item.name} value={item.name} />)}</datalist>
      </label>
      <label>Тариф<input name="plan" maxLength={80} list={`${formId}-plans`} defaultValue={subscription?.plan ?? ''} placeholder={plans[0] ? `Например, ${plans[0]}` : 'Можно указать вручную'} />
        <datalist id={`${formId}-plans`}>{plans.map(plan => <option key={plan} value={plan} />)}</datalist>
      </label>
      <div className="pay-form-row">
        <label>Сумма, USD<input name="amount" inputMode="decimal" required defaultValue={subscription ? usdInput(subscription.amount_cents) : ''} placeholder="20.00" /></label>
        <label>Период<select value={period} onChange={event => setPeriod(event.target.value as PaymentPeriod)}>
          <option value="monthly">{periodText('monthly')}</option>
          <option value="yearly">{periodText('yearly')}</option>
          <option value="once">{periodText('once')}</option>
        </select></label>
      </div>
      <label>Следующая оплата<input name="next_payment" type="date" defaultValue={subscription?.next_payment ?? ''} /></label>
      <label>Подотчёт<select value={report} onChange={event => { setReport(event.target.value); setAccount('') }}>
        {reports.map(item => <option key={item.id} value={item.id}>{item.title} · {item.starts}</option>)}
      </select></label>
      <label>Карта в USD<select value={card?.id ?? ''} onChange={event => setAccount(event.target.value)} required>
        {cards.length === 0 && <option value="">Нет карты в USD</option>}
        {cards.map(item => <option key={item.id} value={item.id}>{accountName(item)}</option>)}
      </select></label>
      <label className="pay-check"><input type="checkbox" checked={active} onChange={event => setActive(event.target.checked)} /> Подписка активна</label>
      <label>Примечание<input name="note" maxLength={500} defaultValue={subscription?.note ?? ''} /></label>
      <button type="submit" disabled={!card}>Сохранить</button>
      <button type="button" onClick={cancel}>Отмена</button>
    </fieldset>
    {action.busy && <p role="status">Сохранение…</p>}
    {action.error && <p role="alert">{action.error}</p>}
  </form>
}

export function PaymentForm({ subscription, account, report, saved, cancel }: {
  subscription: Subscription
  account: Account | undefined
  report: Report | undefined
  saved: () => void
  cancel: () => void
}) {
  const action = useAction()
  const [entry] = useState(() => crypto.randomUUID())
  const [feeEntry] = useState(() => crypto.randomUUID())

  return <form onSubmit={event => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    void action.run(async () => {
      if (!account) throw new Error('Карта подписки не найдена в подотчёте')
      const amount = parseUsd(text(data, 'amount'))
      const feeText = text(data, 'fee')
      const fee = feeText ? parseUsd(feeText, true) : 0
      const { data: confirmed, error } = await supabase.rpc('pay_make_payment', {
        p_subscription: subscription.id,
        p_entry: entry,
        p_fee_entry: fee > 0 ? feeEntry : null,
        p_paid_at: text(data, 'paid_at'),
        p_amount: amount,
        p_fee: fee,
        p_note: text(data, 'note')
      })
      if (error) throw error
      if (confirmed !== entry) throw new Error('Платёж не подтверждён. Проверьте журнал подотчёта')
      saved()
    })
  }}>
    <fieldset disabled={action.busy}>
      <legend>Оплатить подписку</legend>
      <div className="pay-payment-summary">
        <strong>{subscription.service}{subscription.plan ? ` ${subscription.plan}` : ''}</strong>
        <span>{subscription.email}</span>
        <small>{report?.title ?? 'Подотчёт'} · {account ? accountName(account) : 'карта не найдена'}</small>
      </div>
      <div className="pay-form-row">
        <label>Дата<input name="paid_at" type="date" required defaultValue={todayIso()} /></label>
        <label>Сумма, USD<input name="amount" inputMode="decimal" required defaultValue={usdInput(subscription.amount_cents)} /></label>
      </div>
      <label>Комиссия, USD<input name="fee" inputMode="decimal" defaultValue="" placeholder="0.00" /></label>
      <label>Примечание<input name="note" maxLength={500} /></label>
      <button type="submit" disabled={!account}>Оплатить и записать в подотчёт</button>
      <button type="button" onClick={cancel}>Отмена</button>
    </fieldset>
    {action.busy && <p role="status">Записываем платёж…</p>}
    {action.error && <p role="alert">{action.error}</p>}
  </form>
}
