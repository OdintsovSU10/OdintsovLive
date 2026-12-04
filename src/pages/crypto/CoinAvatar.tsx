import type { FC } from 'react'
import type { ICoin } from './coins'
import styles from './CoinAvatar.module.css'

interface ICoinAvatarProps {
  coin: ICoin
}

const TONES = [styles.tone0, styles.tone1, styles.tone2, styles.tone3, styles.tone4, styles.tone5]

const toneFor = (id: string): string => {
  let hash = 0
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) % 997
  return TONES[hash % TONES.length]
}

/** Круг с первой буквой тикера: внешние картинки на проде закрыты CSP */
export const CoinAvatar: FC<ICoinAvatarProps> = ({ coin }) => (
  <span className={`${styles.avatar} ${toneFor(coin.id)}`} aria-hidden="true">
    {(coin.symbol || coin.name || '?').charAt(0).toUpperCase()}
  </span>
)
