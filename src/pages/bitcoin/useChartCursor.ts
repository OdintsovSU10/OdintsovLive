import { useCallback, useEffect, useRef } from 'react'
import type { MouseHandlerDataParam } from 'recharts'
import { getActiveIndex, type CursorReading } from './chartData'

const TOUCH_HOLD_MS = 2500
/** После касания браузер шлёт синтетические mouse-события — считаем их касанием */
const SYNTHETIC_MOUSE_MS = 1000

/** Обработчики recharts для показаний курсора: мышь — пока наведена, касание — ещё пару секунд после отпускания */
export const useChartCursor = <T,>(
  rows: T[],
  toReading: (row: T) => CursorReading | null,
  onCursor: (reading: CursorReading | null) => void
) => {
  const lastIndexRef = useRef<number | null>(null)
  const timerRef = useRef<number | null>(null)
  const lastTouchRef = useRef(0)

  const cancelTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  const reset = useCallback(() => {
    lastIndexRef.current = null
    onCursor(null)
  }, [onCursor])

  const scheduleHold = useCallback(() => {
    cancelTimer()
    timerRef.current = window.setTimeout(reset, TOUCH_HOLD_MS)
  }, [reset])

  const apply = useCallback(
    (state: MouseHandlerDataParam) => {
      const index = getActiveIndex(state)
      if (index === lastIndexRef.current) return

      lastIndexRef.current = index
      const row = index === null ? undefined : rows[index]
      onCursor(row ? toReading(row) : null)
    },
    [rows, toReading, onCursor]
  )

  const touchedRecently = () => Date.now() - lastTouchRef.current < SYNTHETIC_MOUSE_MS

  const handleTouchMove = useCallback(
    (state: MouseHandlerDataParam) => {
      lastTouchRef.current = Date.now()
      cancelTimer()
      apply(state)
    },
    [apply]
  )

  const handleMouseMove = useCallback(
    (state: MouseHandlerDataParam) => {
      if (touchedRecently()) {
        lastTouchRef.current = Date.now()
        apply(state)
        scheduleHold()
        return
      }
      cancelTimer()
      apply(state)
    },
    [apply, scheduleHold]
  )

  const handleTouchEnd = useCallback(() => {
    lastTouchRef.current = Date.now()
    scheduleHold()
  }, [scheduleHold])

  const handleLeave = useCallback(() => {
    if (touchedRecently()) return
    cancelTimer()
    reset()
  }, [reset])

  // Данные сменились (листание, обновление) — прежний индекс уже ничего не значит
  useEffect(() => {
    lastIndexRef.current = null
  }, [rows])

  useEffect(() => () => cancelTimer(), [])

  return { onMouseMove: handleMouseMove, onTouchMove: handleTouchMove, onMouseLeave: handleLeave, onTouchEnd: handleTouchEnd }
}
