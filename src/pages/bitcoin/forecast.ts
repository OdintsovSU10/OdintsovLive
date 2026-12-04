export interface PricePoint {
  timestamp: number
  price: number
}

export interface ForecastPoint {
  timestamp: number
  price: number
  lower: number
  upper: number
}

export const FORECAST_HORIZON_DAYS = 30
export const FORECAST_LOOKBACK_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000
const Z_95 = 1.96

export function forecastPrices(
  points: PricePoint[],
  horizonDays = FORECAST_HORIZON_DAYS,
  lookbackDays = FORECAST_LOOKBACK_DAYS
): ForecastPoint[] {
  const recent = points.slice(-lookbackDays)
  if (recent.length < 3) return []

  const n = recent.length
  const xs = recent.map((_, index) => index)
  const ys = recent.map(point => Math.log(point.price))
  const meanX = xs.reduce((sum, value) => sum + value, 0) / n
  const meanY = ys.reduce((sum, value) => sum + value, 0) / n

  let sxx = 0
  let sxy = 0
  for (let index = 0; index < n; index += 1) {
    const dx = xs[index] - meanX
    sxx += dx * dx
    sxy += dx * (ys[index] - meanY)
  }

  if (sxx === 0) return []

  const slope = sxy / sxx
  const intercept = meanY - slope * meanX

  let residualSum = 0
  for (let index = 0; index < n; index += 1) {
    const predicted = intercept + slope * xs[index]
    residualSum += (ys[index] - predicted) ** 2
  }

  const residualStd = Math.sqrt(residualSum / Math.max(1, n - 2))
  const lastTimestamp = recent[n - 1].timestamp

  return Array.from({ length: horizonDays }, (_, index) => {
    const step = index + 1
    const x = n - 1 + step
    const logPrice = intercept + slope * x
    const distance = x - meanX
    const standardError = residualStd * Math.sqrt(1 + 1 / n + (distance * distance) / sxx)

    return {
      timestamp: lastTimestamp + step * DAY_MS,
      price: Math.exp(logPrice),
      lower: Math.exp(logPrice - Z_95 * standardError),
      upper: Math.exp(logPrice + Z_95 * standardError)
    }
  })
}
