import { supabase } from '../../lib/supabase'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { message, type Report } from './types'
import { deleteReportFilesFirst } from './delete-report.mjs'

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
export function usePageLock() {
  const held=useRef(false), [busy,setBusy]=useState(false)
  return {busy, acquire:()=>{if(held.current) return false; held.current=true; setBusy(true); return true},
    release:()=>{held.current=false; setBusy(false)}}
}
export const PageLock=createContext<ReturnType<typeof usePageLock>|null>(null)
export function useAction() {
  const page=useContext(PageLock)
  const lock = useRef(false), [busy,setBusy] = useState(false), [error,fail] = useState('')
  async function run(task: () => Promise<void>) {
    if (lock.current || (page && !page.acquire())) return
    lock.current=true; setBusy(true); fail('')
    try { await task() } catch (e) { fail(message(e)) } finally { lock.current=false; setBusy(false); page?.release() }
  }
  return {busy,error,run}
}
export const bucket = supabase.storage.from('ac-receipts')
export interface ReceiptFile { name: string; created_at: string | null; size: number | null }
export async function listFiles(prefix: string): Promise<ReceiptFile[]> {
  const all: ReceiptFile[] = []
  for (;;) {
    const { data,error } = await bucket.list(prefix,{limit:100,offset:all.length,sortBy:{column:'name',order:'asc'}})
    if (error) throw error
    if (!data.length) return all
    all.push(...data.map(x=>({name:x.name,created_at:x.created_at??null,size:x.metadata?.size??null})))
  }
}
export async function files(prefix: string) {
  return (await listFiles(prefix)).map(x=>x.name)
}
async function removeFiles(owner: string, id: string) {
  const prefix=`${owner}/${id}`, names=await files(prefix)
  for (let i=0;i<names.length;i+=100) {
    const paths=names.slice(i,i+100).map(name=>`${prefix}/${name}`)
    const {data,error}=await bucket.remove(paths)
    if (error) throw error
    const removed=new Set(data?.map(file=>file.name))
    if (!paths.every(path=>removed.has(path))) throw new Error('Storage не подтвердил удаление всех файлов')
  }
}
export async function removeEntry(owner: string, id: string) {
  await removeFiles(owner,id)
  const {error}=await supabase.from('ac_entries').delete().eq('owner',owner).eq('id',id).select('id').single()
  if (error) throw error
}
export async function removeReport(owner: string, report: Report) {
  async function rpc(checkOnly:boolean) {
    const {data,error}=await supabase.rpc('ac_delete_report',{p_report:report.id,p_title:report.title,p_check_only:checkOnly})
    if(error) throw error
    return data
  }
  await deleteReportFilesFirst(report.id,{check:()=>rpc(true),entries:()=>rows<{id:string}>('ac_entries',owner,report.id),
    clear:id=>removeFiles(owner,id),finish:()=>rpc(false)})
}
