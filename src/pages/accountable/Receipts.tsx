import { useCallback,useState } from 'react'
import { bucket,files,useAction,useLoad } from './data'

const formats: Record<string,string> = {'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'}
export default function Receipts({prefix}:{prefix:string}) {
  const load=useCallback(()=>files(prefix),[prefix]), list=useLoad(load), action=useAction()
  const [link,setLink]=useState<{url:string;name:string}|null>(null)
  return <section aria-label="Вложения"><h3>Подтверждения</h3>
    <p>JPEG, PNG, WebP или PDF до 10 МиБ. Скрывайте полные номера карт на снимках.</p>
    <label>Добавить файлы<input type="file" multiple disabled={action.busy} accept={Object.keys(formats).join(',')} onChange={e=>{
      const selected=Array.from(e.target.files??[]); e.target.value=''
      void action.run(async()=>{
        for(const f of selected) if(!formats[f.type] || !f.size || f.size>10485760) throw new Error(`Недопустимый формат или размер: ${f.name}`)
        try { for(const f of selected) {
          const {error}=await bucket.upload(`${prefix}/${crypto.randomUUID()}.${formats[f.type]}`,f,{contentType:f.type,upsert:false})
          if(error) throw error
        } } finally {list.refresh()}
      })
    }}/></label>
    {action.busy && <p role="status">Обработка вложений…</p>}
    {action.error && <p role="alert">{action.error}</p>}
    {list.error ? <button onClick={list.refresh}>{list.error} · Повторить</button> : !list.data ? <p>Загрузка…</p> : !list.data.length ? <p>Пока нет вложений</p> : list.data.map((name,i)=><div className="ac-line" key={name}>
      <span>Файл {i+1} · {name.split('.').pop()}</span><button disabled={action.busy} onClick={()=>void action.run(async()=>{
        setLink(null); const {data,error}=await bucket.createSignedUrl(`${prefix}/${name}`,120); if(error) throw error; setLink({name,url:data.signedUrl})
      })}>Получить ссылку</button>{link?.name===name && <a href={link.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Открыть (2 мин)</a>}
      <button disabled={action.busy} onClick={()=>{ if(confirm('Удалить вложение?')) void action.run(async()=>{
        const {error}=await bucket.remove([`${prefix}/${name}`]); if(error) throw error; setLink(null); list.refresh()
      }) }}>Удалить файл</button></div>)}
  </section>
}
