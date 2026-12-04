import type { CandleRow, ChartRow, IOverlayFlags } from './chartData'
import { formatKeyTitle, formatPercent, formatPlain, formatVolume } from './format'
import type { Interval } from './intervals'

export type TooltipRow = ChartRow | CandleRow

export interface ITooltipItem {
  label: string
  value: string
  /** Цвет значения: рост / падение */
  tone?: 'up' | 'down'
}

export interface ITooltipSection {
  /** Подзаголовок секции (прошлый прогноз) */
  heading?: string
  items: ITooltipItem[]
}

export interface ITooltipCard {
  title: string
  sections: ITooltipSection[]
}

const isCandleRow = (row: TooltipRow): row is CandleRow => 'close' in row

const range = (low: number, high: number) => `${formatPlain(low)}–${formatPlain(high)}`

const percentItem = (label: string, change: number): ITooltipItem => ({
  label,
  value: formatPercent(change),
  tone: change >= 0 ? 'up' : 'down'
})

const changeItem = (label: string, value: number, prev: number | undefined): ITooltipItem[] =>
  prev && prev > 0 ? [percentItem(label, value / prev - 1)] : []

const volumeItem = (volume: number | undefined): ITooltipItem[] =>
  volume === undefined ? [] : [{ label: 'Объём', value: formatVolume(volume) }]

const factItems = (row: TooltipRow, overlays: IOverlayFlags, interval: Interval): ITooltipItem[] => {
  if (isCandleRow(row)) {
    const { open, high, low, close } = row
    if (open === undefined || high === undefined || low === undefined || close === undefined) return []
    return [
      { label: 'Открытие', value: formatPlain(open) },
      { label: 'Максимум', value: formatPlain(high) },
      { label: 'Минимум', value: formatPlain(low) },
      { label: 'Закрытие', value: formatPlain(close) },
      ...changeItem('Изменение', close, row.prev),
      ...volumeItem(row.volume)
    ]
  }

  if (row.price === undefined) return []
  return [
    { label: 'Цена', value: formatPlain(row.price) },
    ...changeItem(interval === '1d' ? 'Изменение за день' : 'Изменение', row.price, row.prev),
    ...(overlays.sma50 && row.sma50 !== undefined ? [{ label: 'SMA 50', value: formatPlain(row.sma50) }] : []),
    ...(overlays.sma200 && row.sma200 !== undefined ? [{ label: 'SMA 200', value: formatPlain(row.sma200) }] : []),
    ...volumeItem(row.volume)
  ]
}

const forecastItems = (row: TooltipRow, overlays: IOverlayFlags): ITooltipItem[] => {
  const items: ITooltipItem[] = []
  if (overlays.analogs && row.analog !== undefined && row.analogDelta !== undefined) {
    items.push({ label: 'По аналогам', value: formatPlain(row.analog) }, percentItem('к текущей', row.analogDelta))
  }
  if (row.median !== undefined) items.push({ label: 'Тренд', value: formatPlain(row.median) })
  if (row.band50) items.push({ label: '50%', value: range(row.band50[0], row.band50[1]) })
  if (row.band90) items.push({ label: '90%', value: range(row.band90[0], row.band90[1]) })
  return items
}

/** Карточка подсказки: факт или (у дней без факта) прогноз, плюс прошлый прогноз, если день в его окне */
export const buildTooltipCard = (
  row: TooltipRow,
  overlays: IOverlayFlags,
  checkLabel: string | null,
  interval: Interval
): ITooltipCard => {
  const isFact = isCandleRow(row) ? row.close !== undefined : row.price !== undefined
  const items = isFact ? factItems(row, overlays, interval) : forecastItems(row, overlays)
  const sections: ITooltipSection[] = items.length > 0 ? [{ items }] : []

  const band = row.checkBand
  if (checkLabel && row.checkMedian !== undefined && band && band[0] !== band[1]) {
    sections.push({
      heading: `Прогноз от ${checkLabel}`,
      items: [
        { label: 'Медиана', value: formatPlain(row.checkMedian) },
        { label: '90%', value: range(band[0], band[1]) }
      ]
    })
  }

  return { title: formatKeyTitle(row.day, interval), sections }
}
