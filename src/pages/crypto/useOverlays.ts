import { useCallback, useState } from 'react'
import type { IOverlayFlags } from './chartData'
import { isInterval, type Interval } from './intervals'

export type OverlayKey = keyof IOverlayFlags

const STORAGE_KEY = 'bitcoin-overlays-v1'
const DEFAULT_FLAGS: IOverlayFlags = { sma50: true, sma200: false, log: false, analogs: true }
const DEFAULT_INTERVAL: Interval = '1d'

/** Наложения и выбранный интервал лежат в одном ключе: у интервала отдельное поле, флаги — булевы */
interface IStored {
  flags: IOverlayFlags
  interval: Interval
}

const DEFAULTS: IStored = { flags: DEFAULT_FLAGS, interval: DEFAULT_INTERVAL }

const readStored = (): IStored => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULTS

    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return DEFAULTS

    const stored = parsed as Partial<Record<OverlayKey | 'interval', unknown>>
    return {
      flags: {
        sma50: typeof stored.sma50 === 'boolean' ? stored.sma50 : DEFAULT_FLAGS.sma50,
        sma200: typeof stored.sma200 === 'boolean' ? stored.sma200 : DEFAULT_FLAGS.sma200,
        log: typeof stored.log === 'boolean' ? stored.log : DEFAULT_FLAGS.log,
        analogs: typeof stored.analogs === 'boolean' ? stored.analogs : DEFAULT_FLAGS.analogs
      },
      interval: isInterval(stored.interval) ? stored.interval : DEFAULT_INTERVAL
    }
  } catch {
    return DEFAULTS
  }
}

const writeStored = ({ flags, interval }: IStored) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...flags, interval }))
  } catch {
    // localStorage недоступен — выбор просто не запоминается
  }
}

/** Наложения графика (аналоги, SMA, лог. шкала) и интервал свечей: выбор хранится в localStorage */
export const useOverlays = () => {
  const [stored, setStored] = useState<IStored>(readStored)

  const update = useCallback((change: (current: IStored) => IStored) => {
    setStored(current => {
      const next = change(current)
      writeStored(next)
      return next
    })
  }, [])

  const toggle = useCallback(
    (key: OverlayKey) => update(current => ({ ...current, flags: { ...current.flags, [key]: !current.flags[key] } })),
    [update]
  )

  const selectInterval = useCallback((interval: Interval) => update(current => ({ ...current, interval })), [update])

  return { overlays: stored.flags, interval: stored.interval, toggle, selectInterval }
}
