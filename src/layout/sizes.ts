export type Dimension = string | number
export type Layout = Record<string, number>
export type PanelSize = { asPercentage: number; inPixels: number }
export type Metrics = { length: number; em: number; rem: number; vw: number; vh: number }
export type Bounds = { min: number; max: number; rest?: number; threshold: number; snap: number[] }

export const clamp = (n: number, min = 0, max = 100) => Math.max(min, Math.min(max, n))
const sum = (list: readonly number[]) => list.reduce((n,x) => n+x,0)

// Public numeric dimensions are pixels. Layouts and unqualified strings use percent.
export function percent(value: Dimension | undefined, metrics: Metrics, fallback: number) {
  const spec = typeof value === 'number' ? value + 'px' : value?.trim()
  const match = spec?.match(/^(\d*\.?\d+)(%|px|em|rem|vw|vh)?$/)
  if (!match) return fallback
  const n = Number(match[1])
  const unit = match[2] as 'px' | '%' | 'em' | 'rem' | 'vw' | 'vh' | undefined
  if (!unit || unit === '%') return clamp(n)
  if (!metrics.length) return fallback
  return clamp(n * (unit === 'px' ? 1 : metrics[unit]) * 100 / metrics.length)
}

export function fit(request: (number | undefined)[], bounds: Bounds[]) {
  if (!request.length) return []
  const open = request.filter(v => v == null).length
  const share = Math.max(0,100 - sum(request.map(n => n ?? 0))) / Math.max(1,open)
  const lows = bounds.map(({rest,min},i) => rest != null && request[i] === rest ? rest : min)
  const highs = bounds.map(({rest,max},i) => rest != null && request[i] === rest ? rest : max)
  const sizes = request.map((v,i) => clamp(v ?? share,lows[i],highs[i]))
  // A constrained pane gives its excess to the remaining flexible panes.
  for (let pass = 0; pass < sizes.length; pass++) {
    const remaining = 100 - sum(sizes)
    if (Math.abs(remaining) < 1e-7) return sizes
    const flex = sizes.filter((n,i) => remaining > 0 ? n < highs[i] : n > lows[i]).length
    if (!flex) break
    sizes.forEach((n,i) => { sizes[i] = clamp(n + remaining / flex, lows[i], highs[i]) })
  }
  // Impossible constraints must still fill the available space without overflow.
  const total = sum(sizes)
  return sizes.map(n => total ? n * 100 / total : 100 / sizes.length)
}

function constrain(value: number, b: Bounds, tolerance: number) {
  if (b.rest != null && value <= b.threshold) return b.rest
  const nearest = b.snap.reduce((best,n) => Math.abs(n-value) < Math.abs(best-value) ? n : best, Infinity)
  return clamp(Math.abs(nearest-value) <= tolerance ? nearest : value, b.min, b.max)
}

// A handle moves its two adjacent panes as a pair. It cannot change the
// total or squeeze either pane into a partially collapsed state.
export function divide(sizes: number[], bounds: Bounds[], i: number, delta: number, tolerance: number) {
  const left = bounds[i], right = bounds[i+1]
  const total = sizes[i]+sizes[i+1]
  let a = constrain(sizes[i]+delta,left,tolerance)
  const b = constrain(total-a,right,tolerance)
  a = total-b
  if ((a < left.min - 1e-6 && Math.abs(a - (left.rest ?? -1)) > 1e-6) || a > left.max + 1e-6) return sizes
  const next = sizes.slice()
  next[i] = a
  next[i+1] = b
  return next
}
