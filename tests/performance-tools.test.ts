import { describe, expect, it } from 'vitest'
import { comparisonArgs, tableArgs } from '../scripts/performance/benchmark-args.mjs'
import { median } from '../scripts/performance/renderer-metrics.mjs'

const pair = ['baseline', 'candidate']

describe('performance comparisons', () => {
  it('uses the same median for odd and even sample counts', () => {
    const times = [30, 12, 21, 1]
    expect(median(times)).toBe(16.5)
    expect(times).toEqual([30, 12, 21, 1])
    expect(median(times.slice(1))).toBe(12)
  })

  it('keeps paint independent of the optional row count and style', () => {
    expect(tableArgs('motion', [...pair, '--paint'])).toMatchObject({
      pairs: 5, rows: 1000, style: 'glass', values: { paint: true },
    })
    expect(tableArgs('motion', [...pair, '6', '120', 'default', '--paint'])).toMatchObject({
      pairs: 6, rows: 120, style: 'default', values: { paint: true },
    })
    expect(tableArgs('motion', [...pair, '--style', 'default'])).toMatchObject({
      style: 'default', values: { paint: false },
    })
    expect(tableArgs('renderer', [...pair, '--bulk', '--refresh', 'rows'])).toMatchObject({
      style: undefined, values: { bulk: true, refresh: 'rows' },
    })
    expect(tableArgs('renderer', [...pair, '--edit', '--outer-theme'])).toMatchObject({
      values: { edit: true, 'outer-theme': true },
    })
    expect(tableArgs('renderer', [...pair, '--edit', '--refresh', 'columns'])).toMatchObject({
      values: { edit: true, bulk: false, refresh: 'columns' },
    })
    expect(tableArgs('renderer', [...pair, '--edit', '--off-page'])).toMatchObject({
      values: { edit: true, 'off-page': true },
    })
  })

  it('rejects malformed comparisons before any browser work', () => {
    expect(() => comparisonArgs({ minimum: 4 }, [...pair, '3'])).toThrow()
    expect(() => comparisonArgs({}, [...pair, '3', 'unused'])).toThrow()
    expect(() => comparisonArgs({}, [...pair, '9007199254740992'])).toThrow()
    expect(() => tableArgs('renderer', [...pair, '1', '120', 'glass'])).toThrow()
    expect(() => tableArgs('renderer', [...pair, '--bulk', '--edit'])).toThrow()
    expect(() => tableArgs('renderer', [...pair, '--outer-theme'])).toThrow()
    expect(() => tableArgs('renderer', [...pair, '--off-page'])).toThrow()
    expect(() => tableArgs('motion', [...pair, '--edit'])).toThrow()
    expect(() => tableArgs('motion', [...pair, '--pait'])).toThrow()
    expect(() => tableArgs('motion', [...pair, '1', '120', 'glass', '--style', 'default'])).toThrow()
  })
})
