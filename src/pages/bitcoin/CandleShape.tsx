import type { FC } from 'react'
import type { CandleRow } from './chartData'

export interface CandleShapeProps {
  x?: number
  y?: number
  width?: number
  height?: number
  payload?: CandleRow
  /** Логарифмическая ось: тело свечи интерполируется по ln цены */
  log?: boolean
}

export const CandleShape: FC<CandleShapeProps> = ({ x = 0, y = 0, width = 0, height = 0, payload, log = false }) => {
  if (!payload || height <= 0) return null

  const { open, close, high, low } = payload
  if (open === undefined || close === undefined || high === undefined || low === undefined) return null

  const scale = (price: number) => (log ? Math.log(price) : price)
  const span = scale(high) - scale(low)
  const priceToY = (price: number) =>
    span > 0 ? y + height - ((scale(price) - scale(low)) / span) * height : y + height / 2

  const yOpen = priceToY(open)
  const yClose = priceToY(close)
  const bodyTop = Math.min(yOpen, yClose)
  const bodyHeight = Math.max(1, Math.abs(yClose - yOpen))
  const bodyWidth = Math.max(1, Math.min(width * 0.7, 14))
  const centerX = x + width / 2
  const color = close >= open ? 'var(--chart-positive)' : 'var(--chart-negative)'

  return (
    <g>
      <line x1={centerX} x2={centerX} y1={y} y2={y + height} stroke={color} strokeWidth={1} />
      <rect x={centerX - bodyWidth / 2} y={bodyTop} width={bodyWidth} height={bodyHeight} fill={color} />
    </g>
  )
}
