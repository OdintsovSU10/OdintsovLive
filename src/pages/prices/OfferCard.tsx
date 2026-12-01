import type { FC } from 'react'
import { formatPrice, formatTime, marketplaceLabel } from './priceFormat'
import type { IPsOffer, IPsSnapshot } from './types'
import styles from './OfferCard.module.css'

interface IOfferCardProps {
  offer: IPsOffer
  snapshot: IPsSnapshot | null
}

const deliveryLine = (snapshot: IPsSnapshot): string | null => {
  const parts: string[] = []
  if (snapshot.delivery_text) parts.push(snapshot.delivery_text)
  if (snapshot.delivery_price !== null) {
    parts.push(snapshot.delivery_price === 0 ? 'бесплатно' : formatPrice(snapshot.delivery_price))
  }
  return parts.length > 0 ? parts.join(' · ') : null
}

export const OfferCard: FC<IOfferCardProps> = ({ offer, snapshot }) => {
  const delivery = snapshot ? deliveryLine(snapshot) : null
  const hasProductRating = snapshot !== null && snapshot.rating !== null

  return (
    <article className={styles.card}>
      <div className={styles.photo}>
        {offer.image_url ? (
          <img className={styles.image} src={offer.image_url} alt={offer.title ?? 'Фото товара'} loading="lazy" />
        ) : (
          <span className={styles.noPhoto}>Нет фото</span>
        )}
      </div>

      <div className={styles.body}>
        <span className={styles.market}>{marketplaceLabel(offer.marketplace)}</span>
        <h2 className={styles.title}>{offer.title ?? 'Без названия'}</h2>

        {snapshot && snapshot.price !== null ? (
          <div className={styles.priceRow}>
            <span className={styles.price}>{formatPrice(snapshot.price)}</span>
            {snapshot.price_card !== null && (
              <span className={styles.priceCard}>{formatPrice(snapshot.price_card)} с картой</span>
            )}
          </div>
        ) : (
          <p className={styles.muted}>Цена не получена</p>
        )}
        {snapshot?.in_stock === false && <p className={styles.warn}>Нет в наличии</p>}

        <dl className={styles.facts}>
          {delivery && (
            <div className={styles.fact}>
              <dt>Доставка</dt>
              <dd>{delivery}</dd>
            </div>
          )}
          {offer.seller && (
            <div className={styles.fact}>
              <dt>Продавец</dt>
              <dd>
                {offer.seller}
                {offer.seller_rating !== null && ` · ★ ${offer.seller_rating}`}
              </dd>
            </div>
          )}
          {hasProductRating && (
            <div className={styles.fact}>
              <dt>Товар</dt>
              <dd>
                ★ {snapshot.rating}
                {snapshot.reviews !== null && ` · отзывов: ${snapshot.reviews}`}
              </dd>
            </div>
          )}
        </dl>

        <div className={styles.footer}>
          {offer.url && (
            <a className={styles.link} href={offer.url} target="_blank" rel="noopener noreferrer">
              Открыть на площадке
            </a>
          )}
          {snapshot && <span className={styles.time}>снимок от {formatTime(snapshot.captured_at)}</span>}
        </div>
      </div>
    </article>
  )
}
