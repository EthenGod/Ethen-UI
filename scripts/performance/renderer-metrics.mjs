// Use the same Chromium counters and units for the production gallery and
// consumer fixtures. ThreadTime is CPU time; TaskDuration includes stalls.
export const statKeys = ['ThreadTime', 'TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration']

export async function rendererProbe(page) {
  const session = await page.context().newCDPSession(page)
  await session.send('Performance.enable')
  return async () => {
    const { metrics } = await session.send('Performance.getMetrics')
    const values = Object.fromEntries(metrics.map(({ name, value }) => [name, value]))
    for (const key of statKeys) {
      if (!Number.isFinite(values[key])) throw new Error('Missing Chromium metric ' + key)
    }
    return values
  }
}

export function elapsedMs(before, after) {
  return Object.fromEntries(statKeys.map(key => [key, (after[key] - before[key]) * 1000]))
}

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2
}
