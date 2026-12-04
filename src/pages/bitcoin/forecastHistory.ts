import type { ForecastPoint } from './forecast'

export interface ForecastSnapshot {
  id: string
  createdAt: number
  baseTimestamp: number
  basePrice: number
  horizonDays: number
  points: ForecastPoint[]
}

const STORAGE_KEY = 'bitcoin-forecast-history-v1'
const MAX_SNAPSHOTS = 60
const MAX_AGE_MS = 365 * 24 * 60 * 60 * 1000

const isForecastPoint = (value: unknown): value is ForecastPoint => {
  if (typeof value !== 'object' || value === null) return false
  const point = value as Partial<ForecastPoint>
  return (
    typeof point.timestamp === 'number'
    && typeof point.price === 'number'
    && typeof point.lower === 'number'
    && typeof point.upper === 'number'
    && Number.isFinite(point.price)
    && point.price > 0
  )
}

const isSnapshot = (value: unknown): value is ForecastSnapshot => {
  if (typeof value !== 'object' || value === null) return false
  const snapshot = value as Partial<ForecastSnapshot>
  return (
    typeof snapshot.id === 'string'
    && typeof snapshot.createdAt === 'number'
    && typeof snapshot.baseTimestamp === 'number'
    && typeof snapshot.basePrice === 'number'
    && typeof snapshot.horizonDays === 'number'
    && Array.isArray(snapshot.points)
    && snapshot.points.length > 0
    && snapshot.points.every(isForecastPoint)
  )
}

export const loadForecastHistory = (): ForecastSnapshot[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []

    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []

    const now = Date.now()
    return parsed
      .filter(isSnapshot)
      .filter(snapshot => now - snapshot.createdAt < MAX_AGE_MS)
      .sort((a, b) => a.createdAt - b.createdAt)
      .slice(-MAX_SNAPSHOTS)
  } catch {
    return []
  }
}

export const saveForecastSnapshot = (snapshot: ForecastSnapshot): ForecastSnapshot[] => {
  const now = Date.now()
  const next = [
    ...loadForecastHistory().filter(item => item.id !== snapshot.id),
    snapshot
  ]
    .filter(item => now - item.createdAt < MAX_AGE_MS)
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(-MAX_SNAPSHOTS)

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // localStorage может быть недоступен — история просто не сохранится
  }

  return next
}
