import type { FC } from 'react'
import { RefreshCw } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import './AppUpdateToast.css'

const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000

// registerType 'prompt': новая версия ставится только по нажатию, без тихого skipWaiting
export const AppUpdateToast: FC = () => {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (registration) window.setInterval(() => void registration.update(), UPDATE_CHECK_INTERVAL_MS)
    },
  })

  if (!needRefresh) return null

  return (
    <div className="update-toast" role="status" aria-live="polite">
      <span className="update-toast-text">Доступна новая версия</span>
      <button type="button" className="update-toast-primary" onClick={() => void updateServiceWorker(true)}>
        <RefreshCw size={16} strokeWidth={1.5} />
        <span>Обновить</span>
      </button>
      <button type="button" onClick={() => setNeedRefresh(false)}>Позже</button>
    </div>
  )
}
