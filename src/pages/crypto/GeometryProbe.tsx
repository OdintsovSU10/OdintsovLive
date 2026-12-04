import { useEffect, type FC } from 'react'
import { usePlotArea, useXAxisDomain, useYAxisDomain } from 'recharts'
import type { IChartGeometry } from './ruler'

interface IGeometryProbeProps {
  log: boolean
  onChange: (geometry: IChartGeometry | null) => void
}

/**
 * Ничего не рисует: сообщает линейке область построения, ключи оси X и домен оси Y.
 * Стоит внутри графика — только там recharts отдаёт эти значения.
 */
export const GeometryProbe: FC<IGeometryProbeProps> = ({ log, onChange }) => {
  const plot = usePlotArea()
  const xDomain = useXAxisDomain()
  const yDomain = useYAxisDomain()

  useEffect(() => {
    const [low, high] = yDomain ?? []
    const keys = (xDomain ?? []).filter((key): key is string => typeof key === 'string')
    if (!plot || typeof low !== 'number' || typeof high !== 'number' || keys.length === 0) {
      onChange(null)
      return
    }
    onChange({ plot: { x: plot.x, y: plot.y, width: plot.width, height: plot.height }, keys, yDomain: [low, high], log })
  }, [plot, xDomain, yDomain, log, onChange])

  useEffect(() => () => onChange(null), [onChange])

  return null
}
