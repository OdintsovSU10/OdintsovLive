import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

interface DragState {
  startX: number
  startOffset: number
  width: number
}

/** Смещение окна графика в днях: стрелки (шаг — полпериода) и перетаскивание мышью */
export const usePanOffset = (dataLength: number, periodDays: number) => {
  const [offset, setOffset] = useState(0)
  const [dragging, setDragging] = useState(false)
  const dragRef = useRef<DragState | null>(null)

  const maxOffset = Math.max(0, dataLength - periodDays)
  const safeOffset = Math.min(offset, maxOffset)
  const step = Math.max(1, Math.round(periodDays / 2))
  const clamp = (value: number) => Math.max(0, Math.min(maxOffset, value))

  useEffect(() => {
    setOffset(value => Math.min(value, maxOffset))
  }, [maxOffset])

  // Листание перетаскиванием — только мышью; касание отдано показаниям курсора
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return
    dragRef.current = { startX: event.clientX, startOffset: safeOffset, width: event.currentTarget.clientWidth || 1 }
    setDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const shift = Math.round((event.clientX - drag.startX) / (drag.width / periodDays))
    setOffset(clamp(drag.startOffset + shift))
  }

  const onPointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return
    dragRef.current = null
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  return {
    offset: safeOffset,
    dragging,
    canEarlier: safeOffset < maxOffset,
    canLater: safeOffset > 0,
    earlier: () => setOffset(clamp(safeOffset + step)),
    later: () => setOffset(clamp(safeOffset - step)),
    reset: () => setOffset(0),
    pointerProps: { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd }
  }
}
