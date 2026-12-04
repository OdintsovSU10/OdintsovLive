import { useState, type FC } from 'react'
import { ClearableInput } from '../../components/ui/ClearableInput'
import { CoinPickerRow } from './CoinPickerRow'
import type { ICoin } from './coins'
import { useCoinSearch } from './useCoinSearch'
import styles from './CoinPicker.module.css'

interface ICoinPickerProps {
  favorites: ICoin[]
  canAddFavorite: boolean
  onSelect: (coin: ICoin) => void
  onToggleFavorite: (coin: ICoin) => void
}

/** Содержимое шторки «Монеты»: поиск CoinGecko; пустой запрос — список избранного */
export const CoinPicker: FC<ICoinPickerProps> = ({ favorites, canAddFavorite, onSelect, onToggleFavorite }) => {
  const [query, setQuery] = useState('')
  const search = useCoinSearch(query)
  const favoriteIds = new Set(favorites.map(coin => coin.id))
  const trimmed = query.trim()

  const renderRow = (coin: ICoin, rank: number | null) => {
    const favorite = favoriteIds.has(coin.id)
    return (
      <CoinPickerRow
        key={coin.id}
        coin={coin}
        rank={rank}
        favorite={favorite}
        starLocked={!favorite && !canAddFavorite}
        onSelect={onSelect}
        onToggleFavorite={onToggleFavorite}
      />
    )
  }

  const renderBody = () => {
    if (trimmed === '') {
      return favorites.length > 0
        ? <ul className={styles.list}>{favorites.map(coin => renderRow(coin, null))}</ul>
        : <p className={styles.hint}>Избранных монет нет. Найдите монету и отметьте её звездой.</p>
    }
    if (!search.active) return <p className={styles.hint}>Введите не меньше двух символов.</p>
    if (search.loading) return <p className={styles.hint}>Ищем…</p>
    if (search.failed) return <p className={styles.hint}>Не удалось выполнить поиск. Попробуйте ещё раз.</p>
    if (search.results.length === 0) return <p className={styles.hint}>Ничего не найдено.</p>
    return <ul className={styles.list}>{search.results.map(coin => renderRow(coin, coin.rank))}</ul>
  }

  return (
    <div className={styles.picker}>
      <ClearableInput
        value={query}
        onChange={event => setQuery(event.target.value)}
        onClear={() => setQuery('')}
        clearLabel="Очистить поиск"
        className={styles.input}
        type="text"
        inputMode="search"
        placeholder="Название или тикер"
        aria-label="Поиск монеты"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
      />
      {renderBody()}
    </div>
  )
}
