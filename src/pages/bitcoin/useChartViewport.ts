import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

export const MIN_WINDOW_DAYS = 7

/** Слева у графика ось Y (width в PriceChart/CandleChart), справа поле — доля курсора считается по области построения */
const PLOT_LEFT_PX = 56
const PLOT_RIGHT_PX = 8
/** Шаг колеса мыши; события с меньшим deltaY (трекпад) и ctrl+колесо масштабируют пропорционально */
const WHEEL_STEP = 1.2
const WHEEL_MIN_STEP_DELTA = 50
const WHEEL_SMOOTH_RATE = 0.002
const WHEEL_FACTOR_MIN = 0.5
const WHEEL_FACTOR_MAX = 2

/** Ширина окна и смещение от правого края (дни); дробные — округляются при выдаче */
interface IView {
  windowDays: number
  offset: number
}

interface IPoint {
  x: number
  y: number
}

interface IDragState {
  startX: number
  startOffset: number
  width: number
  windowDays: number
}

interface IPinchState {
  startDistance: number
  startWindow: number
  /** Индекс дня (дробный), который был под серединой между пальцами в начале щипка */
  anchorIndex: number
  /** Щипок начат на текущем окне — держим правый край, чтобы прогноз не пропадал */
  atEnd: boolean
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

const clampWindow = (windowDays: number, length: number) =>
  clamp(windowDays, MIN_WINDOW_DAYS, length > 0 ? Math.max(MIN_WINDOW_DAYS, length) : Number.POSITIVE_INFINITY)

const clampOffset = (offset: number, windowDays: number, length: number) =>
  clamp(offset, 0, Math.max(0, length - windowDays))

/** Ограничение длиной данных выводится при чтении, в состояние не пишется: сменился режим — прежняя ширина вернётся */
const normalize = (view: IView, length: number): IView => {
  const windowDays = clampWindow(view.windowDays, length)
  return { windowDays, offset: clampOffset(view.offset, windowDays, length) }
}

const distance = (a: IPoint, b: IPoint) => Math.hypot(a.x - b.x, a.y - b.y)

/** Доля ширины области построения (0…1) под координатой clientX */
const plotFraction = (element: HTMLElement, clientX: number) => {
  const rect = element.getBoundingClientRect()
  const plotWidth = Math.max(1, rect.width - PLOT_LEFT_PX - PLOT_RIGHT_PX)
  return clamp((clientX - rect.left - PLOT_LEFT_PX) / plotWidth, 0, 1)
}

/** Множитель ширины окна для одного события колеса: < 1 — приблизить */
const wheelFactor = (event: WheelEvent) => {
  const stepped = !event.ctrlKey && (event.deltaMode !== 0 || Math.abs(event.deltaY) >= WHEEL_MIN_STEP_DELTA)
  if (stepped) return event.deltaY < 0 ? 1 / WHEEL_STEP : WHEEL_STEP
  return clamp(Math.exp(event.deltaY * WHEEL_SMOOTH_RATE), WHEEL_FACTOR_MIN, WHEEL_FACTOR_MAX)
}

/**
 * Окно графика: ширина (windowDays) и смещение (offset) в днях.
 * Стрелки (шаг — полокна), перетаскивание мышью или пальцем, колесо и щипок двумя пальцами.
 */
export const useChartViewport = (dataLength: number, initialWindowDays: number) => {
  const [view, setView] = useState<IView>({ windowDays: initialWindowDays, offset: 0 })
  const [dragging, setDragging] = useState(false)

  const viewRef = useRef(view)
  const lengthRef = useRef(dataLength)
  lengthRef.current = dataLength

  const pointersRef = useRef(new Map<number, IPoint>())
  const dragRef = useRef<IDragState | null>(null)
  const pinchRef = useRef<IPinchState | null>(null)
  const wheelCleanupRef = useRef<(() => void) | null>(null)

  const current = useCallback(() => normalize(viewRef.current, lengthRef.current), [])

  const commit = useCallback((next: IView) => {
    viewRef.current = next
    setView(next)
  }, [])

  const safe = normalize(view, dataLength)
  const windowDays = Math.round(safe.windowDays)
  const offset = Math.round(safe.offset)
  const maxOffset = Math.max(0, dataLength - windowDays)
  const step = Math.max(1, Math.round(windowDays / 2))

  /** Приближение/отдаление: день под долей fraction остаётся под курсором, края — прижимаются */
  const zoomAt = useCallback(
    (factor: number, fraction: number) => {
      const length = lengthRef.current
      const { windowDays: from, offset: fromOffset } = current()
      const to = clampWindow(from * factor, length)
      // На текущем окне (offset 0) правый край прижат — иначе прогноз пропадает с первого шага
      const nextOffset = fromOffset < 0.5 ? 0 : fromOffset + (1 - fraction) * (from - to)
      commit({ windowDays: to, offset: clampOffset(nextOffset, to, length) })
    },
    [commit, current]
  )

  // passive: false — иначе preventDefault не сработает и страница прокрутится под колесом
  const chartRef = useCallback(
    (node: HTMLDivElement | null) => {
      wheelCleanupRef.current?.()
      wheelCleanupRef.current = null
      if (!node) return

      const onWheel = (event: WheelEvent) => {
        if (event.deltaY === 0) return
        event.preventDefault()
        zoomAt(wheelFactor(event), plotFraction(node, event.clientX))
      }
      node.addEventListener('wheel', onWheel, { passive: false })
      wheelCleanupRef.current = () => node.removeEventListener('wheel', onWheel)
    },
    [zoomAt]
  )

  useEffect(() => () => wheelCleanupRef.current?.(), [])

  const startDrag = (point: IPoint, element: HTMLElement) => {
    const now = current()
    dragRef.current = {
      startX: point.x,
      startOffset: Math.round(now.offset),
      width: element.clientWidth || 1,
      windowDays: Math.round(now.windowDays)
    }
  }

  const startPinch = (first: IPoint, second: IPoint, element: HTMLElement) => {
    const now = current()
    const fraction = plotFraction(element, (first.x + second.x) / 2)
    pinchRef.current = {
      startDistance: Math.max(1, distance(first, second)),
      startWindow: now.windowDays,
      anchorIndex: lengthRef.current - now.offset - now.windowDays + fraction * now.windowDays,
      atEnd: now.offset < 0.5
    }
    dragRef.current = null
  }

  const applyPinch = (first: IPoint, second: IPoint, element: HTMLElement) => {
    const pinch = pinchRef.current
    if (!pinch) return
    const length = lengthRef.current
    const nextWindow = clampWindow(pinch.startWindow * (pinch.startDistance / Math.max(1, distance(first, second))), length)
    const fraction = plotFraction(element, (first.x + second.x) / 2)
    const nextOffset = pinch.atEnd ? 0 : length - pinch.anchorIndex - (1 - fraction) * nextWindow
    commit({ windowDays: nextWindow, offset: clampOffset(nextOffset, nextWindow, length) })
  }

  const firstTwo = (): [IPoint, IPoint] | null => {
    const [first, second] = [...pointersRef.current.values()]
    return first && second ? [first, second] : null
  }

  // Листание перетаскиванием влево-вправо; вертикальный жест остаётся прокрутке страницы (touch-action: pan-y)
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const element = event.currentTarget
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    element.setPointerCapture(event.pointerId)
    setDragging(true)

    const pair = firstTwo()
    if (pair && !pinchRef.current) startPinch(pair[0], pair[1], element)
    else if (!pair) startDrag({ x: event.clientX, y: event.clientY }, element)
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY })

    if (pinchRef.current) {
      const pair = firstTwo()
      if (pair) applyPinch(pair[0], pair[1], event.currentTarget)
      return
    }

    const drag = dragRef.current
    if (!drag) return
    const length = lengthRef.current
    const shift = Math.round((event.clientX - drag.startX) / (drag.width / drag.windowDays))
    commit({ windowDays: viewRef.current.windowDays, offset: clampOffset(drag.startOffset + shift, drag.windowDays, length) })
  }

  const onPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const pointers = pointersRef.current
    if (!pointers.delete(event.pointerId)) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }

    const [rest] = [...pointers.values()]
    if (pinchRef.current && pointers.size < 2) {
      pinchRef.current = null
      // Остался один палец — листание продолжается от его текущего положения, без прыжка
      if (rest) startDrag(rest, event.currentTarget)
    }

    if (pointers.size === 0) {
      dragRef.current = null
      pinchRef.current = null
      setDragging(false)
    }
  }

  return {
    windowDays,
    offset,
    dragging,
    chartRef,
    canEarlier: offset < maxOffset,
    canLater: offset > 0,
    earlier: () => commit({ windowDays: viewRef.current.windowDays, offset: clampOffset(offset + step, windowDays, dataLength) }),
    later: () => commit({ windowDays: viewRef.current.windowDays, offset: clampOffset(offset - step, windowDays, dataLength) }),
    reset: () => commit({ windowDays: viewRef.current.windowDays, offset: 0 }),
    /** Ширина окна кнопкой периода: смещение сбрасывается */
    setWindow: (days: number) => commit({ windowDays: days, offset: 0 }),
    pointerProps: { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd }
  }
}
