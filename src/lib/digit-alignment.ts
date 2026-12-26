// Open Sans proportional numerals at 10x, normalized to a 14px em.
// Advance, left/right bearings, ink area and centroid offset. The compact
// meter uses 700. For controls around 500–600 use the lighter measurements.
const medium = [
  [8.28, .80, .78, 33, 0],    [6.50, .32, 2.08, 18, .06],
  [7.77, .52, .55, 28, .18],  [7.96, .55, .70, 29, .49],
  [8.09, .30, .29, 30, .42],  [7.96, .81, .75, 30, .01],
  [8.15, .75, .60, 33, -.13], [7.26, .10, .26, 23, .27],
  [8.28, .74, .74, 36, -.02], [8.15, .66, .69, 33, .16],
] as const
const bold = [
  [8.47, .70, .77, 44, 0],   [7.24, .23, 2.11, 26, .03],
  [7.83, .49, .34, 37, .24], [8.01, .56, .55, 38, .42],
  [8.14, .25, .38, 38, .38], [8.01, .72, .59, 40, -.03],
  [8.43, .71, .62, 43, -.05], [7.48, .18, .10, 30, .30],
  [8.36, .70, .66, 46, -.02], [8.43, .64, .79, 43, .05],
] as const

export function meterAdvance(digit: string) {
  return bold[Number(digit)]?.[0] ?? 8
}

// Return the physical adjustment in em. Other numbering systems, placeholders
// and long numbers keep their own shaping and direction.
export function digitShift(digits: string, face: 'medium' | 'tabular' | 'bold' = 'medium') {
  if (!/^\d{1,4}$/.test(digits)) return 0
  const metrics = face === 'bold' ? bold : medium
  const fixed = face === 'tabular'
  let width = 0
  let weight = 0
  let moment = 0
  for (const digit of digits) {
    const [advance, , , area, offset] = metrics[Number(digit)]
    const slot = fixed ? 8 : advance
    moment += area * (width + slot / 2 + offset)
    width += slot
    weight += area
  }
  // Equal outside gaps first. Correcting by ink mass alone pushes a
  // light trailing 7 too far towards the rim. Fixed slots add equal
  // space on both sides of each proportional glyph.
  const first = metrics[Number(digits[0])]
  const last = metrics[Number(digits[digits.length - 1])]
  const left = first[1] + (fixed ? (8 - first[0]) / 2 : 0)
  const right = last[2] + (fixed ? (8 - last[0]) / 2 : 0)
  const gaps = (right - left) / 2
  const ink = width / 2 - moment / weight
  return Math.max(-.6, Math.min(.6, .82 * gaps + .18 * ink)) / 14
}

// Indent shifts centered text by half its value, leaving the editing
// surface, selection marker and keyboard target in their original slots.
export function digitIndent(text: string) {
  const shift = digitShift(text)
  return shift ? { textIndent: 2 * shift + 'em', direction: 'ltr' as const } : undefined
}
