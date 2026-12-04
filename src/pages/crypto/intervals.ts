import { CACHE_TTL_MS, REFRESH_MS } from './api'
import { DAY_MS } from './forecast'

export type Interval = '1d' | '1h' | '5m'

export const INTERVALS: Interval[] = ['1d', '1h', '5m']

export const isInterval = (value: unknown): value is Interval => value === '1d' || value === '1h' || value === '5m'

export interface IIntervalConfig {
  /** Подпись переключателя интервала */
  label: string
  /** Длина свечи, мс */
  stepMs: number
  /** Кэш свечей в localStorage живёт столько, мс */
  cacheTtlMs: number
  /** Автообновление, мс */
  refreshMs: number
  /** Горизонт прогноза, свечей; null — зависит от ширины окна (дневные) */
  horizon: number | null
  /** Ширина окна при выборе интервала, свечей */
  defaultWindow: number
  /** Минимум окна при приближении, свечей */
  minWindow: number
}

const MINUTE_MS = 60 * 1000

export const INTERVAL_CONFIG: Record<Interval, IIntervalConfig> = {
  '1d': {
    label: '1д',
    stepMs: DAY_MS,
    cacheTtlMs: CACHE_TTL_MS,
    refreshMs: REFRESH_MS,
    horizon: null,
    defaultWindow: 90,
    minWindow: 7
  },
  '1h': {
    label: '1ч',
    stepMs: 60 * MINUTE_MS,
    cacheTtlMs: 2 * MINUTE_MS,
    refreshMs: 2 * MINUTE_MS,
    horizon: 24,
    defaultWindow: 168,
    minWindow: 12
  },
  '5m': {
    label: '5м',
    stepMs: 5 * MINUTE_MS,
    cacheTtlMs: 30 * 1000,
    refreshMs: 30 * 1000,
    horizon: 12,
    defaultWindow: 288,
    minWindow: 12
  }
}

export interface IWindowOption {
  label: string
  /** Ширина окна в свечах */
  bars: number
}

/** Кнопки периода: ширина окна зависит от интервала */
export const WINDOW_OPTIONS: Record<Interval, IWindowOption[]> = {
  '1d': [
    { label: '7д', bars: 7 },
    { label: '30д', bars: 30 },
    { label: '90д', bars: 90 },
    { label: 'Год', bars: 365 }
  ],
  '1h': [
    { label: '1д', bars: 24 },
    { label: '3д', bars: 72 },
    { label: '7д', bars: 168 },
    { label: '30д', bars: 720 }
  ],
  '5m': [
    { label: '2ч', bars: 24 },
    { label: '6ч', bars: 72 },
    { label: '1д', bars: 288 },
    { label: '3д', bars: 864 }
  ]
}

/**
 * Ключ строки графика: на дневных — день UTC «2026-12-04», на внутридневных — свеча UTC до минуты
 * «2026-12-04T14:05Z». Строки сортируются как время; в местное время ключ переводится только при показе.
 */
export const rowKey = (timestamp: number, interval: Interval): string => {
  const iso = new Date(timestamp).toISOString()
  return interval === '1d' ? iso.slice(0, 10) : `${iso.slice(0, 16)}Z`
}

/** Время (мс) начала свечи по ключу строки */
export const keyToMs = (key: string): number => Date.parse(key.length === 10 ? `${key}T00:00:00Z` : key)
