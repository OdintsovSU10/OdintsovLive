import { useState, type FC, type FormEvent } from 'react'
import { ClearableInput } from '../../components/ui/ClearableInput'
import { OfferCard } from './OfferCard'
import { detectMarketplace, formatPrice, formatTime, marketplaceLabel } from './priceFormat'
import { usePriceJob } from './usePriceJob'
import { useRecentJobs } from './useRecentJobs'
import type { IPsJob, TJobStatus } from './types'
import styles from './PricesPage.module.css'

const STATUS_LABEL: Record<TJobStatus, string> = {
  queued: 'В очереди',
  running: 'Идёт сбор',
  done: 'Готово',
  failed: 'Ошибка',
}

const jobPrice = (job: IPsJob, prices: Record<number, number>): number | null => {
  if (typeof job.result?.price === 'number') return job.result.price
  const offerId = job.result?.offer_id
  return offerId !== undefined && prices[offerId] !== undefined ? prices[offerId] : null
}

export const PricesPage: FC = () => {
  const [input, setInput] = useState('')
  const [hint, setHint] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const { jobs, prices, loading, reload } = useRecentJobs()
  const { view, submit, open } = usePriceJob(() => void reload())

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    const url = input.trim()
    if (!url) return
    setSubmitting(true)
    const result = await submit(url)
    setSubmitting(false)
    setHint(result.ok ? null : result.message)
  }

  const busy = submitting || view.phase === 'pending'

  return (
    <div className={styles.page}>
      <h1 className={styles.heading}>Цены</h1>

      <form className={styles.form} onSubmit={event => void handleSubmit(event)} noValidate>
        <ClearableInput
          className={styles.input}
          wrapperClassName={styles.field}
          type="url"
          value={input}
          placeholder="Ссылка на товар WB, Ozon, Маркета или AliExpress"
          aria-label="Ссылка на товар WB, Ozon, Маркета или AliExpress"
          aria-invalid={hint !== null}
          clearLabel="Очистить ссылку"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          onChange={event => {
            setInput(event.target.value)
            setHint(null)
          }}
          onClear={() => {
            setInput('')
            setHint(null)
          }}
        />
        <button type="submit" className={styles.button} disabled={busy || input.trim() === ''}>
          {busy ? 'Ищем…' : 'Найти'}
        </button>
      </form>
      {hint && <p className={styles.hint} role="alert">{hint}</p>}

      <section className={styles.result} aria-live="polite">
        {view.phase === 'pending' && (
          <p className={styles.status}>
            {view.status === 'running' ? 'Сборщик открыл страницу, ждём данные…' : 'Задача в очереди…'}
          </p>
        )}
        {view.phase === 'offline' && <p className={styles.statusBad}>Сборщик не в сети (домашний ПК)</p>}
        {view.phase === 'error' && <p className={styles.statusBad}>{view.message}</p>}
        {view.phase === 'done' && <OfferCard offer={view.offer} snapshot={view.snapshot} />}
      </section>

      <section className={styles.recent}>
        <h2 className={styles.subheading}>Последние запросы</h2>
        {loading && <p className={styles.status}>Загрузка…</p>}
        {!loading && jobs.length === 0 && <p className={styles.status}>Запросов пока нет</p>}
        <ul className={styles.list}>
          {jobs.map(job => {
            const price = jobPrice(job, prices)
            return (
              <li key={job.id}>
                <button type="button" className={styles.row} onClick={() => open(job)}>
                  <span className={styles.rowTime}>{formatTime(job.created_at)}</span>
                  <span className={styles.rowMarket}>
                    {marketplaceLabel(detectMarketplace(job.payload?.url))}
                  </span>
                  <span className={`${styles.badge} ${styles[`badge_${job.status}`]}`}>
                    {STATUS_LABEL[job.status]}
                  </span>
                  <span className={styles.rowPrice}>{price !== null ? formatPrice(price) : ''}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}

export default PricesPage
