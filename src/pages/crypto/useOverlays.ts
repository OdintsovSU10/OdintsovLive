import { useCallback, useState } from 'react'
import type { IOverlayFlags } from './chartData'

export type OverlayKey = keyof IOverlayFlags

const STORAGE_KEY = 'bitcoin-overlays-v1'
const DEFAULTS: IOverlayFlags = { sma50: true, sma200: false, log: false, analogs: true }

const readStored = (): IOverlayFlags => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULTS

    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return DEFAULTS

    const stored = parsed as Partial<Record<OverlayKey, unknown>>
    return {
      sma50: typeof stored.sma50 === 'boolean' ? stored.sma50 : DEFAULTS.sma50,
      sma200: typeof stored.sma200 === 'boolean' ? stored.sma200 : DEFAULTS.sma200,
      log: typeof stored.log === 'boolean' ? stored.log : DEFAULTS.log,
      analogs: typeof stored.analogs === 'boolean' ? stored.analogs : DEFAULTS.analogs
    }
  } catch {
    return DEFAULTS
  }
}

const writeStored = (flags: IOverlayFlags) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(flags))
  } catch {
    // localStorage недоступен — выбор просто не запоминается
  }
}

/** Наложения графика (аналоги, SMA, лог. шкала): выбор хранится в localStorage */
export const useOverlays = () => {
  const [overlays, setOverlays] = useState<IOverlayFlags>(readStored)

  const toggle = useCallback((key: OverlayKey) => {
    setOverlays(current => {
      const next = { ...current, [key]: !current[key] }
      writeStored(next)
      return next
    })
  }, [])

  return { overlays, toggle }
}
