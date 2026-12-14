import { useContext, useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { PageLock } from './data'

/** Native modal keeps focus and background interaction inside the active form. */
export default function Dialog({title,close,children,variant}:{title:string;close:()=>void;children:ReactNode;variant?:'sheet'}) {
  const ref=useRef<HTMLDialogElement>(null), titleId=useId(), page=useContext(PageLock)
  const busy=!!page?.busy
  useEffect(()=>{
    const dialog=ref.current!, previous=document.activeElement as HTMLElement|null
    const overflow=document.body.style.overflow
    document.body.style.overflow='hidden'
    dialog.showModal()
    return ()=>{
      dialog.close()
      document.body.style.overflow=overflow
      if(previous?.isConnected) previous.focus()
    }
  },[])
  return <dialog ref={ref} className={`ac-dialog${variant === 'sheet' ? ' ac-sheet' : ''}`} aria-labelledby={titleId} aria-busy={busy}
    onCancel={e=>{e.preventDefault();if(!busy) close()}}
    onClick={e=>{
      if(e.target!==e.currentTarget || busy) return
      const r=e.currentTarget.getBoundingClientRect()
      if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) close()
    }}>
    <div className="ac-dialog-layout">
      <header className="ac-dialog-head"><h2 id={titleId}>{title}</h2><button type="button" className="ac-icon" disabled={busy} onClick={close} aria-label="Закрыть диалог" autoFocus><X size={20} strokeWidth={1.5}/></button></header>
      <div className="ac-dialog-body">{children}</div>
    </div>
  </dialog>
}
