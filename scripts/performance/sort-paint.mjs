import assert from 'node:assert/strict'

// This pass is intentionally separate from the renderer and layout probes.
// A positive WAAPI time alone doesn't tell us whether the first new frame
// contains any row text. Trace only the fixed, long-distance reversal fixture.
export async function sortPaint(page) {
  const region = await page.locator('tbody').evaluate(body => {
    const second = body.rows[1].getBoundingClientRect()
    const last = body.rows[body.rows.length - 1].getBoundingClientRect()
    // Exclude the header, the selected first row and the outer frame.
    // At a full reversal all incoming rows here must come from off screen.
    if (last.top - innerHeight < innerHeight) return null
    const checks = [0, 1].map(i => {
      const { x, y, width, height } = body.rows[i].querySelector('.eu-row-check span').getBoundingClientRect()
      return { x, y, width, height }
    })
    return { x: second.x + 2, y: second.y + 2, width: 160, viewport: innerWidth, checks }
  })
  assert(region, 'Use at least 100 rows for the long-distance paint diagnostic')
  const client = await page.context().newCDPSession(page)
  const events = []
  client.on('Tracing.dataCollected', ({ value }) => {
    for (const e of value) if (e.name === 'Screenshot' || e.name.startsWith('table-')) events.push(e)
  })
  await page.evaluate(() => {
    window.addEventListener('keydown', () => performance.mark('table-key'), { capture: true, once: true })
    const observer = new MutationObserver(() => {
      observer.disconnect()
      performance.mark('table-commit')
    })
    observer.observe(document.querySelector('th[aria-sort]'), { attributeFilter: ['aria-sort'] })
  })
  await client.send('Tracing.start', {
    categories: '-*,blink.user_timing,disabled-by-default-devtools.screenshot',
  })
  await page.waitForTimeout(120)
  await page.keyboard.press('Enter')
  // A busy compositor can still be presenting old glass rows after 1.3 s.
  // Leave room for the settled reference without polling layout mid-trace.
  await page.waitForTimeout(3500)
  const complete = new Promise(resolve => client.once('Tracing.tracingComplete', resolve))
  await client.send('Tracing.end')
  await complete
  await client.detach()

  const key = events.find(e => e.name === 'table-key').ts
  const commit = events.find(e => e.name === 'table-commit').ts
  const frames = events.filter(e => e.name === 'Screenshot' && e.args.snapshot && e.ts >= commit)
    .sort((a, b) => a.ts - b.ts)
  assert(frames.length > 1, 'Missing Chromium filmstrip')
  // Horizontal contrast picks up vertical strokes in checkboxes and glyphs,
  // without counting horizontal row dividers. Decode only after recording.
  const contrast = await page.evaluate(async ({ region, data }) => {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const samples = []
    for (const snapshot of data) {
      const image = new Image()
      image.src = 'data:image/jpeg;base64,' + snapshot
      await image.decode()
      const scale = image.width / region.viewport
      canvas.width = image.width
      canvas.height = image.height
      ctx.drawImage(image, 0, 0)
      const sample = ({ x, y, width, height }) => ctx.getImageData(
        Math.round(x * scale), Math.round(y * scale), Math.round(width * scale), Math.round(height * scale))
      // Compositor queues can present old frames after the DOM commit.
      // Only the old order has a blue check in row one. Compare the two
      // check interiors so the backdrop color cancels in either theme.
      const [first, second] = region.checks.map(check => {
        const { data } = sample(check)
        let chroma = 0
        for (let i = 0; i < data.length; i += 4) chroma += data[i + 2] - data[i]
        return chroma * 4 / data.length
      })
      const { data: pixels, width: w, height: h } = sample({ ...region, height: image.height / scale - region.y - 4 })
      let sum = 0
      for (let j = 0; j < h; j++) {
        for (let i = (j * w + 1) * 4 + 1; i < (j + 1) * 4 * w; i += 4) {
          sum += Math.abs(pixels[i] - pixels[i - 4])
        }
      }
      samples.push({ edges: sum / (w * h), check: first - second })
    }
    return samples
  }, { region, data: frames.map(e => e.args.snapshot) })
  const final = contrast.at(-1).edges
  assert(final > 0, 'Missing settled content')
  const strip = frames.map((event, i) => ({
    ms: (event.ts - key) / 1000, detail: contrast[i].edges / final, check: contrast[i].check,
  }))
  // Earlier check toggles can be queued too. Start after the last
  // checked frame, not the first unchecked frame.
  const arrival = strip.findLastIndex(frame => frame.check >= 20) + 1
  assert(arrival < strip.length - 1, 'Incomplete new order in the filmstrip')
  const first = strip[arrival]
  return {
    commitMs: (commit - key) / 1000, queuedFrames: arrival, firstPaintMs: first.ms,
    firstDetail: first.detail, quarterDetailMs: strip.slice(arrival).find(frame => frame.detail >= .25).ms, strip,
  }
}
