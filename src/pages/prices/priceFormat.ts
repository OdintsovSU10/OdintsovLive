import type { TMarketplace } from './types'

const PRICE_FORMAT = new Intl.NumberFormat('ru-RU')

export const formatPrice = (value: number): string => `${PRICE_FORMAT.format(value)} ₽`

export const formatTime = (iso: string): string =>
  new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })

const WB_HOSTS = ['wildberries.ru', 'wb.ru']
const OZON_HOSTS = ['ozon.ru']

const hostMatches = (host: string, domains: string[]): boolean =>
  domains.some(domain => host === domain || host.endsWith(`.${domain}`))

export const detectMarketplace = (rawUrl: string | null | undefined): TMarketplace | null => {
  if (!rawUrl) return null
  try {
    const host = new URL(rawUrl.trim()).hostname.toLowerCase()
    if (hostMatches(host, WB_HOSTS)) return 'wb'
    if (hostMatches(host, OZON_HOSTS)) return 'ozon'
  } catch {
    return null
  }
  return null
}

export const MARKETPLACE_LABEL: Record<string, string> = {
  wb: 'Wildberries',
  ozon: 'Ozon',
}

export const marketplaceLabel = (code: string | null): string =>
  code ? MARKETPLACE_LABEL[code] ?? code : '—'
