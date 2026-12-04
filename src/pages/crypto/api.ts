/** Только same-origin прокси: на проде CSP не пускает браузер на внешние адреса */
export const COINGECKO_API = '/btc-api/coingecko/api/v3'
export const BINANCE_API = '/btc-api/binance/api/v3'

export const REFRESH_MS = 5 * 60 * 1000
export const CACHE_TTL_MS = 10 * 60 * 1000

export class HttpError extends Error {
  status: number

  constructor(status: number) {
    super(`HTTP ${status}`)
    this.status = status
  }
}

export const fetchJson = async <T,>(url: string, signal?: AbortSignal): Promise<T> => {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new HttpError(response.status)
  return (await response.json()) as T
}

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null
