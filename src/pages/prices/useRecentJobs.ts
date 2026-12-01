import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { IPsJob } from './types'

const JOB_FIELDS = 'id, status, payload, result, error, created_at'
const LIMIT = 20

export const useRecentJobs = () => {
  const [jobs, setJobs] = useState<IPsJob[]>([])
  const [prices, setPrices] = useState<Record<number, number>>({})
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    const { data } = await supabase
      .from('ps_jobs')
      .select(JOB_FIELDS)
      .eq('kind', 'fetch_url')
      .order('created_at', { ascending: false })
      .limit(LIMIT)
      .overrideTypes<IPsJob[], { merge: false }>()
    const rows = data ?? []
    setJobs(rows)
    setLoading(false)

    const offerIds = rows
      .filter(job => job.status === 'done' && job.result?.offer_id && typeof job.result.price !== 'number')
      .map(job => job.result?.offer_id as number)
    if (offerIds.length === 0) return
    const { data: snaps } = await supabase
      .from('ps_price_snapshots')
      .select('offer_id, price, captured_at')
      .in('offer_id', offerIds)
      .order('captured_at', { ascending: false })
      .overrideTypes<{ offer_id: number; price: number | null; captured_at: string }[], { merge: false }>()
    const latest: Record<number, number> = {}
    for (const snap of snaps ?? []) {
      if (snap.price !== null && latest[snap.offer_id] === undefined) latest[snap.offer_id] = snap.price
    }
    setPrices(latest)
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  return { jobs, prices, loading, reload }
}
