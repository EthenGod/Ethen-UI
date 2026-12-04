import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

// Compare the composited pixels with the local reflection disabled. Keep the
// incident source, genuine SVG lens, hover, pointer and wallpaper stationary.
async function comparePixels(page, a, b, glyph = false) {
  return page.evaluate(async ([before, after, ink]) => {
    async function pixels(png) {
      const bytes = Uint8Array.from(atob(png), c => c.charCodeAt(0))
      const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }))
      const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')
      ctx.drawImage(image, 0, 0)
      image.close()
      return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data
    }
    const old = await pixels(before), current = await pixels(after)
    if (ink) {
      const linear = Array.from({ length: 256 }, (_, i) => i / 255 <= .04045 ? i / 3294.6 : ((i / 255 + .055) / 1.055) ** 2.4)
      const luminance = (data, i) => .2126 * linear[data[i]] + .7152 * linear[data[i + 1]] + .0722 * linear[data[i + 2]]
      let strongest = 1
      for (let i = 0; i < old.length; i += 4) {
        const a = luminance(old, i), b = luminance(current, i)
        strongest = Math.max(strongest, (Math.max(a, b) + .05) / (Math.min(a, b) + .05))
      }
      return strongest
    }
    let total = 0
    for (let i = 0; i < old.length; i++) if (i % 4 !== 3) total += Math.abs(old[i] - current[i])
    return total / (old.length * .75)
  }, [a.toString('base64'), b.toString('base64'), glyph])
}

export async function checkGlassSceneLight(page) {
  const cards = page.locator('.eu-suite-grid [data-component]')
  const left = await cards.nth(0).boundingBox(), right = await cards.nth(1).boundingBox()
  const heading = await cards.nth(0).locator('header').first().boundingBox()
  const x = Math.round((left.x + left.width + right.x) / 2)
  const y = Math.round(heading.y + heading.height / 2)
  await page.mouse.move(x, y)
  await expect(page.locator('.eu-scene-light[data-on]')).toHaveCount(1)
  const supported = await page.evaluate(() => matchMedia('(prefers-reduced-transparency:no-preference)').matches && CSS.supports('backdrop-filter', 'blur(1px)'))
  if (!supported) {
    await expect(page.locator('.dk-material-light')).toHaveCount(0)
    return { opaqueFallback: true }
  }
  for (const card of [cards.nth(0), cards.nth(1)])
    await expect(card.locator(':scope > [data-eu-glass-layer] > .dk-material-light')).toHaveCount(1)
  const clips = [Math.floor(left.x + left.width - 4), Math.ceil(right.x + 1)]
    .map(edge => ({ x: edge, y: y - 7, width: 3, height: 14 }))
  const capture = async () => {
    const frames = []
    for (const clip of clips) frames.push(await page.screenshot({ clip, caret: 'hide' }))
    return frames
  }
  const lit = await capture()
  const mask = await page.addStyleTag({ content: '.dk-material-light { visibility:hidden !important; }' })
  let unlit
  try { unlit = await capture() } finally { await mask.evaluate(el => el.remove()) }
  const edgeDifferences = await Promise.all(lit.map((frame, i) => comparePixels(page, frame, unlit[i])))
  assert(edgeDifferences.every(value => value > .75), 'The source in the gap must reflect on both nearby card rims: ' + edgeDifferences)
  const field = page.getByRole('textbox', { name: '文档标题' })
  const patch = field.locator('..').locator(':scope > canvas.dk-material-light')
  await field.hover()
  const hoverWidth = (await patch.boundingBox()).width
  const receiver = page.locator('.eu-suite-glass > .dk-light-overlay')
  await receiver.evaluate(el => {
    el.dataset.holds = '0'
    new MutationObserver(rows => {
      for (const row of rows) if (row.oldValue === null) el.dataset.holds = String(Number(el.dataset.holds) + 1)
    }).observe(el, { attributes: true, attributeFilter: ['data-held'], attributeOldValue: true })
  })
  await field.click({ delay: 20 })
  await expect(receiver).toHaveAttribute('data-holds', '0')
  await page.mouse.down()
  try {
    await expect(receiver).toHaveAttribute('data-held', '')
    await expect.poll(async () => (await patch.boundingBox()).width).toBeGreaterThan(hoverWidth + 18)
  } finally { await page.mouse.up() }
  await expect(receiver).not.toHaveAttribute('data-held', '')
  await expect(page.locator('[data-eu-held-light]')).toHaveCount(0)
  await expect.poll(async () => Math.abs((await patch.boundingBox()).width - hoverWidth)).toBeLessThan(2)
  await expect(field).toBeFocused()

  const select = page.getByRole('combobox', { name: '正文字号' })
  if (await page.evaluate(() => CSS.supports('selector(::picker(select))'))) {
    await select.click()
    await expect.poll(() => select.evaluate(el => el.matches(':open'))).toBe(true)
    const option = select.locator('option').nth(1)
    await option.hover()
    const menu = select.locator('.dk-picker-size')
    const inside = select.locator(':scope > canvas.dk-material-light')
    await expect.poll(async () => {
      const a = await menu.boundingBox(), b = await inside.boundingBox()
      return !!a && !!b && b.x >= a.x - 2 && b.y >= a.y - 2 &&
        b.x + b.width <= a.x + a.width + 2 && b.y + b.height <= a.y + a.height + 2
    }).toBe(true)
    await page.keyboard.press('Escape')
    await expect(select).toBeFocused()
  }

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await field.hover()
  await expect(page.locator('.dk-material-light,.eu-scene-light[data-on]')).toHaveCount(0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await field.hover({ position: { x: 6, y: 12 } })
  await expect(patch).toHaveCount(1)
  return { adjacentEdgeDifference: edgeDifferences, shortPress: true, sustainedPress: true, livePreference: true }
}

// Hide only the glyph fill; measure the same pixels of its actual lit backing.
// Antialiased edge pixels are partial coverage, so compare the strongest ink.
async function glyphContrast(page, clip) {
  const ink = await page.screenshot({ clip, caret: 'hide' })
  const mask = await page.addStyleTag({ content: '[data-test-pressed-ink] {-webkit-text-fill-color:transparent !important;}' })
  try {
    const paper = await page.screenshot({ clip, caret: 'hide' })
    return await comparePixels(page, ink, paper, true)
  } finally { await mask.evaluate(el => el.remove()) }
}

async function inkOn(page, target, name, compareHoverFill = false) {
  await target.scrollIntoViewIfNeeded()
  const inkCenter = await target.evaluate(el => {
    const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode()
    const range = document.createRange()
    range.selectNodeContents(text)
    const b = range.getBoundingClientRect()
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  })
  await page.mouse.move(inkCenter.x, inkCenter.y)
  await page.mouse.down()
  try {
    await expect(page.locator('.dk-light-overlay[data-held]')).toHaveCount(1)
    // Let both the 220ms light exposure and contact spring reach their endpoint.
    await page.waitForTimeout(350)
    const clip = await target.evaluate(el => {
      const text = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      let node
      while ((node = text.nextNode()) && !node.textContent.trim()) {}
      const range = document.createRange()
      range.selectNodeContents(node)
      node.parentElement.setAttribute('data-test-pressed-ink', '')
      const b = range.getBoundingClientRect()
      return { x: Math.floor(b.x), y: Math.floor(b.y + scrollY), width: Math.ceil(b.width), height: Math.ceil(b.height) }
    })
    const contrast = await glyphContrast(page, clip)
    const mode = new URL(page.url()).searchParams.get('mode')
    console.log(`Pressed glass ink (${mode}, ${name}): ${contrast.toFixed(3)}:1`)
    assert(contrast >= 4.5, `${name} in ${mode} mode measured ${contrast.toFixed(3)}:1 during a sustained press`)
    if (compareHoverFill && mode === 'dark') {
      // Keep the pointer, glyphs, refraction and pressure fixed. Isolate the
      // normal hover fill that the older material kept using during a hold.
      await expect(target).toHaveAttribute('data-eu-held-light', '')
      const reference = await page.addStyleTag({ content: '.dk-button[data-eu-held-light][data-pressed] {background-color:var(--dk-glass-hover-fill)!important;transition-property:none!important;}' })
      try {
        const ordinary = await glyphContrast(page, clip)
        console.log(`Same held ${name} with ordinary hover fill: ${ordinary.toFixed(3)}:1`)
      } finally { await reference.evaluate(el => el.remove()) }
    }
    return contrast
  } finally {
    await target.evaluate(el => {
      el.removeAttribute('data-test-pressed-ink')
      el.querySelector('[data-test-pressed-ink]')?.removeAttribute('data-test-pressed-ink')
    })
    await page.mouse.up()
  }
}

export async function checkPressedGlassInk(page) {
  const button = page.locator('.eu-suite-grid [data-component]').first().getByRole('button', { name: /最小用法/ })
  // A field label has no material of its own; it sits on the large panel.
  const label = page.locator('.eu-reading-spread label').first()
  const labelInk = await inkOn(page, label, 'reading field label')
  const buttonInk = await inkOn(page, button, 'first card usage button', true)
  // Releasing the button activates its ordinary inspector action.
  const inspector = page.getByRole('dialog')
  await expect(inspector).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(inspector).toHaveCount(0)
  return { button: buttonInk, label: labelInk }
}
