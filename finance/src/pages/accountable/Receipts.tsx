import { useCallback, useEffect, useState } from 'react'
import { Download, FileText, Paperclip, Trash2, Upload } from 'lucide-react'
import Dialog from './Dialog'
import { bucket, listFiles, useAction, useLoad, type ReceiptFile } from './data'

const formats: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }
const images = new Set(['jpg', 'png', 'webp'])
const ext = (name: string) => name.split('.').pop() ?? ''

function meta(file: ReceiptFile) {
  const date = file.created_at
    ? new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(file.created_at))
    : 'дата неизвестна'
  const size = file.size === null ? '' : file.size < 1024 ? `${file.size} Б` : file.size < 1048576 ? `${Math.round(file.size / 1024)} КБ` : `${(file.size / 1048576).toFixed(1)} МБ`
  return `${date}${size ? ` · ${size}` : ''}`
}

export default function Receipts({ prefix }: { prefix: string }) {
  const load = useCallback(() => listFiles(prefix), [prefix]), list = useLoad(load), action = useAction()
  const [preview, setPreview] = useState<{ file: ReceiptFile; url: string; index: number } | null>(null)
  const [confirm, setConfirm] = useState('')

  useEffect(() => {
    if (!preview) return
    const timer = window.setTimeout(() => setPreview(current => current?.file.name === preview.file.name ? null : current), 120000)
    return () => window.clearTimeout(timer)
  }, [preview])

  const download = async (file: ReceiptFile, index: number) => {
    await action.run(async () => {
      const { data, error } = await bucket.download(`${prefix}/${file.name}`)
      if (error) throw error
      const url = URL.createObjectURL(data)
      const a = document.createElement('a')
      a.href = url; a.download = `Документ ${index + 1}.${ext(file.name)}`
      document.body.append(a); a.click(); a.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    })
  }
  const open = async (file: ReceiptFile, index: number) => {
    await action.run(async () => {
      const { data, error } = await bucket.createSignedUrl(`${prefix}/${file.name}`, 120)
      if (error) throw error
      const url = (data as { signedUrl?: string }).signedUrl
      if (!url) throw new Error('Не удалось получить превью документа')
      setPreview({ file, url, index })
    })
  }
  const remove = async (name: string) => {
    await action.run(async () => {
      const { error } = await bucket.remove([`${prefix}/${name}`])
      if (error) throw error
      setPreview(current => current?.file.name === name ? null : current)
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
      <Upload size={18} strokeWidth={1.5} /><span>Загрузить документ</span>
    </label>
    <small>Можно сфотографировать · JPEG, PNG, WebP, PDF до 10 МиБ · Превью 2 минуты</small>
    {action.busy && <p role="status">Обработка документа…</p>}
    {action.error && <p role="alert">{action.error}</p>}
    {list.error ? <button onClick={list.refresh}>{list.error} · Повторить</button> : !list.data ? <p>Загрузка…</p> : !list.data.length ? <p>Пока нет документов</p> :
      <ul className="ac-receipt-list">{list.data.map((file, i) => <li key={file.name} className="ac-receipt-row">
        <button className="ac-receipt-open" disabled={action.busy} onClick={() => void open(file, i)}>
          <Paperclip size={18} strokeWidth={1.5} /><span className="ac-receipt-text"><strong>Документ {i + 1} · {ext(file.name).toUpperCase()}</strong><small>{meta(file)}</small></span>
        </button>
        <button className="ac-icon" aria-label={`Скачать документ ${i + 1}`} disabled={action.busy} onClick={() => void download(file, i)}><Download size={18} strokeWidth={1.5} /></button>
        <button className="ac-icon" aria-label={`Удалить документ ${i + 1}`} disabled={action.busy} onClick={() => setConfirm(file.name)}><Trash2 size={18} strokeWidth={1.5} /></button>
        {confirm === file.name && <div className="ac-receipt-confirm"><span>Удалить документ {i + 1}?</span><button onClick={() => setConfirm('')}>Отмена</button><button className="ac-danger" onClick={() => void remove(file.name)}>Удалить</button></div>}
      </li>)}</ul>}
    {preview && <Dialog title={`Документ ${preview.index + 1}`} close={() => setPreview(null)}>
      <div className="ac-preview-modal">
        {images.has(ext(preview.file.name))
          ? <img src={preview.url} alt="Предпросмотр документа" />
          : <object data={preview.url} type="application/pdf" aria-label="Предпросмотр PDF"><FileText size={28} strokeWidth={1.5} /><span>PDF не отобразился в браузере</span></object>}
        <small>Превью доступно 2 минуты. Повторное открытие создаёт новую ссылку.</small>
        <div className="ac-line"><button onClick={() => void download(preview.file, preview.index)}><Download size={16} strokeWidth={1.5} />Скачать</button><button onClick={() => setPreview(null)}>Закрыть</button></div>
      </div>
    </Dialog>}
  </section>
}
