import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'

function integer(raw, minimum, name) {
  const value = Number(raw)
  assert(/^\d+$/.test(raw) && Number.isSafeInteger(value) && value >= minimum,
    `${name} must be an integer of at least ${minimum}`)
  return value
}

// Reject stray arguments before launching a browser. A misspelled switch
// must never silently select a different fixture or measurement mode.
export function comparisonArgs({ runs = 3, minimum = 1, options = {}, extra = 0 } = {}, args = process.argv.slice(2)) {
  const { positionals, values } = parseArgs({ args, allowPositionals: true, options })
  const [baseline, candidate, count = String(runs), ...rest] = positionals
  assert(baseline && candidate, 'Supply both baseline and candidate')
  assert(rest.length <= extra, 'Unexpected argument: ' + rest[extra])
  return { baseline, candidate, count: integer(count, minimum, 'Runs'), values, rest }
}

export function tableArgs(kind, args = process.argv.slice(2)) {
  const motion = kind === 'motion'
  const options = motion ? {
    paint: { type: 'boolean', default: false },
  } : {
    'fresh-browser': { type: 'boolean', default: false },
    bulk: { type: 'boolean', default: false },
    edit: { type: 'boolean', default: false },
    'outer-theme': { type: 'boolean', default: false },
    'off-page': { type: 'boolean', default: false },
    refresh: { type: 'string', default: 'stable' },
  }
  const { baseline, candidate, count: pairs, values, rest } = comparisonArgs({
    runs: 5, extra: motion ? 2 : 1, options: { style: { type: 'string' }, ...options },
  }, args)
  const [rows = '1000', positionalStyle] = rest
  // The original sort command accepts the style after ROWS.
  assert(positionalStyle === undefined || values.style === undefined, 'Specify the style only once')
  const style = positionalStyle ?? values.style ?? (motion ? 'glass' : undefined)
  assert(style === undefined || style === 'glass' || style === 'default', 'Choose --style glass or --style default')
  assert(!values.edit || !values.bulk, 'Choose --edit or --bulk')
  assert(!values['outer-theme'] || values.edit, 'Use --outer-theme with --edit')
  assert(!values['off-page'] || values.edit, 'Use --off-page with --edit')
  if (!motion) assert(['stable', 'rows', 'columns'].includes(values.refresh), 'Choose --refresh stable, rows or columns')
  return { baseline, candidate, pairs, rows: integer(rows, 3, 'Rows'), style, values }
}
