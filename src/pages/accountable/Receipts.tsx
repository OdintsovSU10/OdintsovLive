import { useCallback, useEffect, useState } from 'react'
import { FileText, Paperclip, Trash2, Upload } from 'lucide-react'
import { bucket, files, useAction, useLoad } from './data'

const formats: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }
const images = new Set(['jpg', 'png', 'webp'])

export default function Receipts({ prefix }: { prefix: string }) {
  const load = useCallback(() => files(prefix), [prefix]), list = useLoad(load), action = useAction()
  const [preview, setPreview] = useState<{ name: string; url: string; ext: string } | null>(null)
  const [confirm, setConfirm] = useState('')

  useEffect(() => {
    if (!preview) return
    const timer = window.setTimeout(() => setPreview(current => current?.name === preview.name ? null : current), 120000)
    return () => window.clearTimeout(timer)
  }, [preview])

  const open = async (name: string) => {
    await action.run(async () => {
      setPreview(null)
      const { data, error } = await bucket.createSignedUrl(`${prefix}/${name}`, 120)
      if (error) throw error
      const url = (data as { signedUrl?: string; signedURL?: string }).signedUrl || (data as { signedURL?: string }).signedURL
      if (!url) throw new Error('Не удалось получить превью документа')
      setPreview({ name, url, ext: name.split('.').pop() ?? '' })
    })
  }
  const remove = async (name: string) => {
    await action.run(async () => {
      const { error } = await bucket.remove([`${prefix}/${name}`])
      if (error) throw error
      setPreview(current => current?.name === name ? null : current)
      setConfirm('')
      list.refresh()
    })
  }

  return <section className="ac-receipts" aria-label="Документы операции">
    <h3>Документы</h3>
    <label className="ac-upload">
      <input type="file" multiple disabled={action.busy} accept={Object.keys(formats).join(',')} onChange={e => {
        const selected = Array.from(e.target.files ?? [])
        e.target.value = ''
        void action.run(async () => {
          for (const f of selected) if (!formats[f.type] || !f.size || f.size > 10485760) throw new Error(`Недопустимый формат или размер: ${f.name}`)
          try {
            for (const f of selected) {
              const { error } = await bucket.upload(`${prefix}/${crypto.randomUUID()}.${formats[f.type]}`, f, { contentType: f.type, upsert: false })
              if (error) throw error
            }
          } finally { list.refresh() }
        })
      }} />
      <Upload size={18} strokeWidth={1.5} />Загрузить или сфотографировать документ
    </label>
    <small>JPEG, PNG, WebP или PDF до 10 МиБ · Превью доступно 2 минуты</small>
    {action.busy && <p role="status">Обработка документа…</p>}
    {action.error && <p role="alert">{action.error}</p>}
    {list.error ? <button onClick={list.refresh}>{list.error} · Повторить</button> : !list.data ? <p>Загрузка…</p> : !list.data.length ? <p>Пока нет документов</p> :
      <ul className="ac-receipt-list">{list.data.map((name, i) => <li key={name}>
        <button className="ac-receipt-open" disabled={action.busy} aria-expanded={preview?.name === name} onClick={() => void open(name)}>
          <Paperclip size={18} strokeWidth={1.5} />Документ {i + 1} · {(name.split('.').pop() ?? '').toUpperCase()}
        </button>
        <button className="ac-icon" aria-label={`Удалить документ ${i + 1}`} disabled={action.busy} onClick={() => setConfirm(name)}><Trash2 size={18} strokeWidth={1.5} /></button>
        {confirm === name && <div className="ac-receipt-confirm"><span>Удалить документ {i + 1}?</span><button onClick={() => setConfirm('')}>Отмена</button><button className="ac-danger" onClick={() => void remove(name)}>Удалить</button></div>}
      </li>)}</ul>}
    {preview && <div className="ac-preview">
      <div className="ac-preview-head"><strong>Просмотр документа</strong><button className="ac-icon" aria-label="Закрыть просмотр" onClick={() => setPreview(null)}>✕</button></div>
      {images.has(preview.ext)
        ? <img src={preview.url} alt="Предпросмотр документа" />
        : <object data={preview.url} type="application/pdf" aria-label="Предпросмотр PDF"><FileText size={28} strokeWidth={1.5} /><span>PDF не отобразился в браузере</span></object>}
      <small>Ссылка действует 2 минуты. Повторное нажатие создаёт новую.</small>
    </div>}
  </section>
}
