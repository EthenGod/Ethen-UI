import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

// Compare painted frames at one fixed coordinate and with the same SVG lens.
export async function comparePixels(page, a, b, glyph = false) {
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

export async function checkGlassPointerLight(page) {
  const root = page.locator('.eu-suite-glass')
  const overlay = root.locator(':scope > .dk-light-overlay')
  const wash = overlay.locator('.dk-light-wash')
  const lens = overlay.locator('.dk-light-clip')
  const spread = lens.locator('.dk-light-spread')
  const button = page.locator('.eu-reading-spread button.dk-button[data-variant="primary"]').first()
  await button.scrollIntoViewIfNeeded()
  await button.hover()
  await expect(overlay).toHaveAttribute('data-on', '')
  await expect(lens).toHaveAttribute('data-on', '')
  await expect(wash).toHaveCSS('opacity', '1')
  const center = await button.evaluate(el => {
    const b = el.getBoundingClientRect()
    return { x: Math.floor(b.x + b.width / 2), y: Math.floor(b.y + b.height / 2), scroll: scrollY }
  })
  // Moving on one surface should update the light, without toggling its visibility.
  const watch = await overlay.evaluateHandle(el => {
    let count = 0
    const observer = new MutationObserver(records => { count += records.length })
    observer.observe(el, { subtree: true, attributes: true, attributeFilter: ['data-on'] })
    return () => {
      observer.disconnect()
      return count
    }
  })
  try {
    await page.mouse.move(center.x + 5, center.y, { steps: 3 })
    await page.mouse.move(center.x, center.y, { steps: 3 })
    await expect.poll(() => lens.evaluate((el, { x, y }) => {
      const rect = el.getBoundingClientRect()
      const [dx, dy] = el.querySelector('.dk-light-sheen').style.translate.split(' ').map(parseFloat)
      return Math.hypot(x - rect.x - dx, y - rect.y - dy)
    }, center)).toBeLessThan(1)
  } finally {
    const changes = await watch.evaluate(stop => stop())
    await watch.dispose()
    assert.equal(changes, 0, 'The light stayed on the same button')
  }
  const clip = { x: center.x - 8, y: center.y + center.scroll - 8, width: 16, height: 16 }
  const lit = await page.screenshot({ clip, caret: 'hide' })
  const mask = await page.addStyleTag({ content: '.dk-light-overlay { visibility:hidden !important; }' })
  let bare
  try { bare = await page.screenshot({ clip, caret: 'hide' }) } finally { await mask.evaluate(el => el.remove()) }
  const difference = await comparePixels(page, lit, bare)
  assert(difference > .2, 'The composited glass pointer light must change the pixels under the pointer')
  await page.mouse.down()
  try {
    await expect(spread).toHaveCSS('opacity', '1')
    const dimensions = await spread.evaluate(el => [el.width, el.height])
    assert.deepEqual(dimensions, [400, 400])
  } finally {
    // Move outside the originating control before releasing to avoid activation.
    await page.mouse.move(center.x + 90, center.y + 30, { steps: 3 })
    await page.mouse.up()
  }
  await expect(spread).toHaveCSS('opacity', '0')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(root.locator('.dk-light-overlay[data-on]')).toHaveCount(0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await button.hover({ position: { x: 8, y: 12 } })
  await expect(overlay).toHaveAttribute('data-on', '')
  const input = page.getByRole('checkbox', { name: '选择海岸', exact: true })
  const tableLight = page.locator('.eu-lg-theme').filter({ has: input }).locator(':scope > .dk-light-overlay .dk-light-spread')
  await checkInterruptedRelease(page, input, tableLight)
  await checkKeyContact(page, input, tableLight)
  await checkTableLens(page, input, tableLight)
  return { difference, release: true, livePreference: true }
}

// A finish event can already be queued when a second press takes over.
// Complete the first release in that exact input turn, without wall-clock races.
async function checkInterruptedRelease(page, input, spread) {
  const selected = await input.isChecked()
  await input.hover()
  await expect(spread).toBeAttached()
  const held = () => spread.evaluate(el => el.getAnimations().some(a => a.playState === 'finished'))
  await page.mouse.down()
  await expect.poll(held).toBe(true)
  await spread.evaluate(el => {
    window.addEventListener('pointerup', () => {
      const [release] = el.getAnimations()
      release.pause()
      window.addEventListener('pointerdown', () => release.finish(), { once: true, capture: true })
    }, { once: true, capture: true })
  })
  await page.mouse.up()
  assert(await spread.evaluate(el => el.getAnimations().some(a => a.playState === 'paused')))
  await page.mouse.down()
  await expect.poll(held).toBe(true)
  await expect(spread).toHaveCSS('opacity', '1')
  await page.mouse.up()
  await expect.poll(() => spread.evaluate(el => el.getAnimations().length)).toBe(0)
  await expect(spread).toHaveCSS('opacity', '0')
  assert.equal(await input.isChecked(), selected)
}

// A modifier does not end a Space press. Moving focus away while
// Space is still down must release both the spring and the light.
async function checkKeyContact(page, input, spread) {
  const row = page.locator('.eu-row-check').filter({ has: input })
  const selected = await input.isChecked()
  await input.focus()
  await page.keyboard.down('Space')
  try {
    await expect(row).toHaveAttribute('data-dk-glass-contact', '')
    await expect(spread).toHaveCSS('opacity', '1')
    await page.keyboard.press('Shift')
    await expect(spread).toHaveCSS('opacity', '1')
    await page.keyboard.press('Tab')
    await expect(input).not.toBeFocused()
    await expect(row).not.toHaveAttribute('data-dk-glass-contact', '')
    await expect(spread).toHaveCSS('opacity', '0')
  } finally { await page.keyboard.up('Space') }
  assert.equal(await input.isChecked(), selected)

  // A pointer on another row takes over. Releasing Space must not
  // release the new contact, even though both use the same light.
  const other = page.getByRole('checkbox', { name: '选择街景', exact: true })
  const initial = await other.isChecked()
  await input.focus()
  await page.keyboard.down('Space')
  try {
    try {
      await other.hover()
      await page.mouse.down()
    } finally { await page.keyboard.up('Space') }
    await expect.poll(() => spread.evaluate(el => el.getAnimations().some(a => a.playState === 'finished'))).toBe(true)
  } finally {
    await page.mouse.move(4, 4)
    await page.mouse.up()
  }
  await expect(spread).toHaveCSS('opacity', '0')
  assert.equal(await other.isChecked(), initial)
  assert.equal(await input.isChecked(), selected)
}

async function checkTableLens(page, input, spread) {
  await input.focus()
  const filter = await input.evaluate(el => el.closest('.eu-table-frame')
    .style.getPropertyValue('--dk-glass-optics').match(/#([^")]+)/)?.[1])
  if (!filter) return // CSS fallback has no pressure map.
  const lens = page.locator('#' + filter + ' feDisplacementMap').first()
  const scale = async () => Number(await lens.getAttribute('scale'))
  const idle = await scale()
  assert(idle > 0)
  const writes = await input.evaluate(async (el, id) => {
    let changes = 0
    const observer = new MutationObserver(records => { changes += records.length })
    observer.observe(document.getElementById(id), { subtree: true, attributeFilter: ['scale'] })
    try {
      // A press and release before the next frame must cancel the tween
      // without invalidating the unchanged displacement map.
      for (const type of ['keydown', 'keyup']) {
        el.dispatchEvent(new KeyboardEvent(type, { key: ' ', code: 'Space', bubbles: true }))
      }
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))
      return changes
    } finally { observer.disconnect() }
  }, filter)
  assert.equal(writes, 0)
  await page.keyboard.down('Space')
  try {
    await expect.poll(scale).toBe(idle * 1.04)
    await page.emulateMedia({ contrast: 'more' })
    await expect.poll(scale).toBe(idle)
    await expect(spread).toHaveCSS('opacity', '0')
    await page.keyboard.press('Tab')
  } finally {
    await page.keyboard.up('Space')
    await page.emulateMedia({ contrast: 'no-preference' })
  }
}

// Hide only the glyph fill; measure the same pixels of its actual lit backing.
// Antialiased edge pixels are partial coverage, so compare the strongest ink.
async function glyphContrast(page, clip) {
  const ink = await page.screenshot({ clip, caret: 'hide' })
  const mask = await page.addStyleTag({ content: `
    [data-test-pressed-ink] { -webkit-text-fill-color:transparent !important; }
    svg[data-test-pressed-ink] { visibility:hidden !important; }
  ` })
  try {
    const paper = await page.screenshot({ clip, caret: 'hide' })
    return await comparePixels(page, ink, paper, true)
  } finally { await mask.evaluate(el => el.remove()) }
}

async function inkOn(page, target, name) {
  await target.scrollIntoViewIfNeeded()
  // Measure the actual foreground, including the icon-only usage action.
  const measure = (el, mark) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    let text
    while ((text = walker.nextNode()) && !text.textContent.trim()) {}
    const ink = text?.parentElement ?? el.querySelector('svg[data-eu-icon-action]')
    if (!ink) throw new Error('Expected visible text or a gallery action icon')
    if (mark) ink.setAttribute('data-test-pressed-ink', '')
    const range = document.createRange()
    if (text) range.selectNodeContents(text)
    const b = (text ? range : ink).getBoundingClientRect()
    if (!mark) return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
    return { x: Math.floor(b.x), y: Math.floor(b.y + scrollY), width: Math.ceil(b.width), height: Math.ceil(b.height) }
  }
  const inkCenter = await target.evaluate(measure, false)
  await page.mouse.move(inkCenter.x, inkCenter.y)
  await page.mouse.down()
  try {
    // Let the restored spread and the contact spring settle.
    await page.waitForTimeout(350)
    const clip = await target.evaluate(measure, true)
    const contrast = await glyphContrast(page, clip)
    const mode = new URL(page.url()).searchParams.get('mode')
    console.log(`Pressed glass ink (${mode}, ${name}): ${contrast.toFixed(3)}:1`)
    assert(contrast >= 4.5, `${name} in ${mode} mode measured ${contrast.toFixed(3)}:1 during a sustained press`)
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
  const buttonInk = await inkOn(page, button, 'first card usage button')
  // Releasing the button activates its ordinary inspector action.
  const inspector = page.getByRole('dialog')
  await expect(inspector).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(inspector).toHaveCount(0)
  return { button: buttonInk, label: labelInk }
}
