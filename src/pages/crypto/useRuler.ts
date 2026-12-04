import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { pixelToPoint, type IChartGeometry, type IPixel, type IRulerSpan } from './ruler'

/** Движение меньше стольких px — это клик, а не измерение */
const MIN_DRAG_PX = 4

type PointerHandler = (event: ReactPointerEvent<HTMLDivElement>) => boolean

/**
 * Линейка: Shift + левая кнопка мыши — протянуть от точки до точки; режим «Линейка» (кнопка) —
 * два касания/клика: начало и конец, третье сбрасывает и выходит из режима.
 * Обработчики возвращают true, если событие взяла линейка — тогда листание графика его не получает.
 */
export const useRuler = (geometry: IChartGeometry | null) => {
  const [span, setSpan] = useState<IRulerSpan | null>(null)
  const [mode, setMode] = useState(false)
  const [dragging, setDragging] = useState(false)

  const spanRef = useRef<IRulerSpan | null>(null)
  const modeRef = useRef(false)
  const geometryRef = useRef(geometry)
  geometryRef.current = geometry
  const dragRef = useRef<{ pointerId: number; origin: IPixel } | null>(null)
  const downRef = useRef(new Set<number>())

  const commitSpan = useCallback((next: IRulerSpan | null) => {
    spanRef.current = next
    setSpan(next)
  }, [])

  const commitMode = useCallback((next: boolean) => {
    modeRef.current = next
    setMode(next)
  }, [])

  const clear = useCallback(() => {
    dragRef.current = null
    commitSpan(null)
    setDragging(false)
  }, [commitSpan])

  const toggleMode = useCallback(() => {
    clear()
    commitMode(!modeRef.current)
  }, [clear, commitMode])

  const exit = useCallback(() => {
    clear()
    commitMode(false)
  }, [clear, commitMode])

  // Esc убирает линейку и выходит из режима
  useEffect(() => {
    if (!span && !mode) return undefined
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') exit()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [span, mode, exit])

  const pixelOf = (event: ReactPointerEvent<HTMLDivElement>): IPixel => {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  const pointAt = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = geometryRef.current
    return current ? pixelToPoint(current, pixelOf(event)) : null
  }

  const onPointerDown: PointerHandler = event => {
    const mouse = event.pointerType === 'mouse'
    if (mouse && event.button !== 0) return false
    downRef.current.add(event.pointerId)

    if (modeRef.current) {
      // Второй палец в режиме — не касание линейки и не щипок
      if (downRef.current.size > 1) return true
      const point = pointAt(event)
      const current = spanRef.current
      if (!point) return true

      if (!current) commitSpan({ start: point, end: null })
      else if (!current.end) commitSpan({ start: current.start, end: point })
      else exit()
      return true
    }

    if (mouse && event.shiftKey) {
      const point = pointAt(event)
      if (!point) return true
      event.currentTarget.setPointerCapture(event.pointerId)
      dragRef.current = { pointerId: event.pointerId, origin: pixelOf(event) }
      commitSpan({ start: point, end: point })
      setDragging(true)
      return true
    }

    // Клик без Shift по графику убирает линейку, а листание идёт как обычно
    if (mouse && spanRef.current) clear()
    return false
  }

  const onPointerMove: PointerHandler = event => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return false

    const point = pointAt(event)
    const current = spanRef.current
    if (point && current) commitSpan({ start: current.start, end: point })
    return true
  }

  const onPointerEnd: PointerHandler = event => {
    downRef.current.delete(event.pointerId)
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return false

    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    const moved = Math.hypot(pixelOf(event).x - drag.origin.x, pixelOf(event).y - drag.origin.y)
    dragRef.current = null
    setDragging(false)
    if (moved < MIN_DRAG_PX) commitSpan(null)
    return true
  }

  return {
    span,
    mode,
    dragging,
    /** Линейка занята: карточка значений скрыта */
    busy: dragging || mode,
    clear,
    toggleMode,
    handlers: { onPointerDown, onPointerMove, onPointerEnd }
  }
}
