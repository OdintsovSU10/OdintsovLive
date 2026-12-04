import type { FC } from 'react'
import { RefreshCw } from 'lucide-react'
import { formatTime } from './format'
import styles from './RefreshControl.module.css'

interface IRefreshControlProps {
  updatedAt: number | null
  busy: boolean
  onRefresh: () => void
  /** Без подписи «обновлено» — только кнопка (телефон) */
  iconOnly?: boolean
}

export const RefreshControl: FC<IRefreshControlProps> = ({ updatedAt, busy, onRefresh, iconOnly = false }) => (
  <div className={styles.group}>
    {!iconOnly && updatedAt !== null && <span className={styles.updated}>обновлено {formatTime(updatedAt)}</span>}
    <button
      type="button"
      className={styles.refresh}
      onClick={onRefresh}
      disabled={busy}
      aria-label="Обновить курс"
      title={updatedAt !== null ? `Обновлено ${formatTime(updatedAt)}` : 'Обновить курс'}
    >
      <RefreshCw size={18} className={busy ? styles.spinning : undefined} />
    </button>
  </div>
)
