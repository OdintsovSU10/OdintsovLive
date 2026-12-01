export type TMarketplace = 'wb' | 'ozon' | 'ymarket' | 'aliexpress'

export type TJobStatus = 'queued' | 'running' | 'done' | 'failed'

export interface IPsJob {
  id: number
  status: TJobStatus
  payload: { url?: string } | null
  result: { offer_id?: number; price?: number } | null
  error: string | null
  created_at: string
}

export interface IPsOffer {
  id: number
  marketplace: string
  url: string | null
  seller: string | null
  seller_rating: number | null
  title: string | null
  image_url: string | null
}

export interface IPsSnapshot {
  offer_id: number
  price: number | null
  price_card: number | null
  delivery_price: number | null
  delivery_text: string | null
  delivery_days: number | null
  in_stock: boolean | null
  rating: number | null
  reviews: number | null
  captured_at: string
}

export type TViewState =
  | { phase: 'idle' }
  | { phase: 'pending'; status: TJobStatus }
  | { phase: 'done'; offer: IPsOffer; snapshot: IPsSnapshot | null }
  | { phase: 'error'; message: string }
  | { phase: 'offline' }
