import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { detectMarketplace } from './priceFormat'
import type { IPsJob, IPsOffer, IPsSnapshot, TViewState } from './types'

const POLL_MS = 2000
const POLL_LIMIT_MS = 90_000
const OFFLINE_AFTER_MS = 60_000
const JOB_FIELDS = 'id, status, payload, result, error, created_at'
const OFFER_FIELDS = 'id, marketplace, url, seller, seller_rating, title, image_url'
const SNAPSHOT_FIELDS =
  'offer_id, price, price_card, delivery_price, delivery_text, delivery_days, in_stock, rating, reviews, captured_at'

export type TSubmitResult = { ok: true } | { ok: false; message: string }

export const usePriceJob = (onJobChanged: () => void) => {
  const [view, setView] = useState<TViewState>({ phase: 'idle' })
  const tokenRef = useRef(0)
  const timerRef = useRef<number | null>(null)

  const stop = useCallback(() => {
    tokenRef.current += 1
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  useEffect(() => stop, [stop])

  const loadCard = useCallback(async (offerId: number, token: number) => {
    const [offerRes, snapRes] = await Promise.all([
      supabase.from('ps_offers').select(OFFER_FIELDS).eq('id', offerId).maybeSingle<IPsOffer>(),
      supabase
        .from('ps_price_snapshots')
        .select(SNAPSHOT_FIELDS)
        .eq('offer_id', offerId)
        .order('captured_at', { ascending: false })
        .limit(1)
        .overrideTypes<IPsSnapshot[], { merge: false }>(),
    ])
    if (token !== tokenRef.current) return
    if (offerRes.error || !offerRes.data) {
      setView({ phase: 'error', message: 'Не удалось загрузить карточку товара' })
      return
    }
    setView({ phase: 'done', offer: offerRes.data, snapshot: snapRes.data?.[0] ?? null })
  }, [])

  const track = useCallback((jobId: number, startedAt: number) => {
    stop()
    const token = tokenRef.current
    const tick = async () => {
      const { data, error } = await supabase
        .from('ps_jobs')
        .select(JOB_FIELDS)
        .eq('id', jobId)
        .maybeSingle<IPsJob>()
      if (token !== tokenRef.current) return
      const elapsed = Date.now() - startedAt
      if (error || !data) {
        setView({ phase: 'error', message: 'Не удалось получить статус задачи' })
        return
      }
      if (data.status === 'done') {
        onJobChanged()
        const offerId = data.result?.offer_id
        if (offerId) await loadCard(offerId, token)
        else setView({ phase: 'error', message: 'Нет данных о товаре' })
        return
      }
      if (data.status === 'failed') {
        onJobChanged()
        setView({
          phase: 'error',
          message: data.error === 'blocked'
            ? 'Нет данных: площадка не пустила сборщик'
            : `Ошибка: ${data.error ?? 'неизвестно'}`,
        })
        return
      }
      if (data.status === 'queued' && elapsed >= OFFLINE_AFTER_MS) {
        setView({ phase: 'offline' })
      } else {
        setView({ phase: 'pending', status: data.status })
      }
      if (elapsed >= POLL_LIMIT_MS) {
        onJobChanged()
        if (data.status === 'running') setView({ phase: 'error', message: 'Сборщик не ответил за 90 секунд' })
        return
      }
      timerRef.current = window.setTimeout(() => void tick(), POLL_MS)
    }
    void tick()
  }, [stop, loadCard, onJobChanged])

  const submit = useCallback(async (url: string): Promise<TSubmitResult> => {
    if (!detectMarketplace(url)) return { ok: false, message: 'Пока поддерживаются WB, Ozon, Яндекс Маркет и AliExpress' }
    stop()
    setView({ phase: 'pending', status: 'queued' })
    const { data, error } = await supabase
      .from('ps_jobs')
      .insert({ kind: 'fetch_url', payload: { url: url.trim() } })
      .select('id')
      .single<{ id: number }>()
    if (error || !data) {
      setView({ phase: 'idle' })
      return { ok: false, message: 'Не удалось создать задачу' }
    }
    onJobChanged()
    track(data.id, Date.now())
    return { ok: true }
  }, [stop, track, onJobChanged])

  const open = useCallback((job: IPsJob) => {
    track(job.id, Date.parse(job.created_at))
  }, [track])

  return { view, submit, open }
}
