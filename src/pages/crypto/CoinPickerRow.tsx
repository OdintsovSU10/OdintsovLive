import type { FC } from 'react'
import { Star } from 'lucide-react'
import { CoinAvatar } from './CoinAvatar'
import type { ICoin } from './coins'
import { MAX_FAVORITES } from './coins'
import styles from './CoinPicker.module.css'

interface ICoinPickerRowProps {
  coin: ICoin
  rank: number | null
  favorite: boolean
  /** Звезду «добавить» нажать нельзя: избранное заполнено */
  starLocked: boolean
  onSelect: (coin: ICoin) => void
  onToggleFavorite: (coin: ICoin) => void
}

/** Строка и звезда — соседние кнопки: тап по строке выбирает монету, по звезде — меняет избранное */
export const CoinPickerRow: FC<ICoinPickerRowProps> = ({ coin, rank, favorite, starLocked, onSelect, onToggleFavorite }) => (
  <li className={styles.row}>
    <button type="button" className={styles.pick} onClick={() => onSelect(coin)}>
      <CoinAvatar coin={coin} />
      <span className={styles.names}>
        <span className={styles.name}>{coin.name}</span>
        <span className={styles.symbol}>{coin.symbol}</span>
      </span>
      {rank !== null && <span className={styles.rank}>#{rank}</span>}
    </button>
    <button
      type="button"
      className={`${styles.star} ${favorite ? styles.starOn : ''}`}
      aria-pressed={favorite}
      aria-label={favorite ? `Убрать ${coin.name} из избранного` : `Добавить ${coin.name} в избранное`}
      title={starLocked ? `Максимум ${MAX_FAVORITES} монет` : undefined}
      disabled={starLocked}
      onClick={() => onToggleFavorite(coin)}
    >
      <Star size={20} />
    </button>
  </li>
)
