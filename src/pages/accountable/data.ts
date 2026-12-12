import { supabase } from '../../lib/supabase'
import { useEffect, useRef, useState } from 'react'
import { message } from './types'

export async function rows<T extends { id: string }>(table: string, owner: string, report?: string): Promise<T[]> {
  const all: T[] = []
  for (;;) {
    let query = supabase.from(table).select('*').eq('owner',owner).order('id')
    if (report) query = query.eq('report_id', report)
    if (all.length) query = query.gt('id',all[all.length-1].id)
    const { data,error } = await query.limit(200)
    if (error) throw error
    if (!data.length) return all
    all.push(...data as T[])
  }
}
export function useLoad<T>(load: () => Promise<T>) {
  const [version, bump] = useState(0), [data,set] = useState<T|null>(null), [error, fail] = useState('')
  useEffect(() => {
    let live = true
    set(null); fail('')
    load().then(value => { if (live) set(value) }).catch(e => { if (live) fail(message(e)) })
    return () => { live = false }
  }, [load,version])
  return { data,error,refresh: () => bump(n=>n+1) }
}
export function useAction() {
  const lock = useRef(false), [busy,setBusy] = useState(false), [error,fail] = useState('')
  async function run(task: () => Promise<void>) {
    if (lock.current) return
    lock.current=true; setBusy(true); fail('')
    try { await task() } catch (e) { fail(message(e)) } finally { lock.current=false; setBusy(false) }
  }
  return {busy,error,run}
}
export const bucket = supabase.storage.from('ac-receipts')
export async function files(prefix: string) {
  const names: string[] = []
  for (;;) {
    const { data,error } = await bucket.list(prefix,{limit:100,offset:names.length,sortBy:{column:'name',order:'asc'}})
    if (error) throw error
    if (!data.length) return names
    names.push(...data.map(x=>x.name))
  }
}
export async function removeEntry(owner: string, id: string) {
  const prefix=`${owner}/${id}`, names=await files(prefix)
  for (let i=0;i<names.length;i+=100) {
    const {error}=await bucket.remove(names.slice(i,i+100).map(name=>`${prefix}/${name}`))
    if (error) throw error
  }
  const {error}=await supabase.from('ac_entries').delete().eq('id',id).select('id').single()
  if (error) throw error
}
