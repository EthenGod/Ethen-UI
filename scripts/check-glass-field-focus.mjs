import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { checkSearchGestures } from './check-search-gestures.mjs'

const [entry = 'out/Ethen-UI-Preview.html', evidence] = process.argv.slice(2)
const base = /^(https?|file):/.test(entry) ? new URL(entry) : pathToFileURL(resolve(entry))
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const results = []
if (evidence) mkdirSync(evidence, { recursive: true })

function appearance(el) {
  const box = el.getBoundingClientRect(), css = getComputedStyle(el)
  return {
    layout: [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight, el.clientLeft, css.borderWidth, css.paddingInline],
    rect: [box.x, box.y, box.width, box.height], border: css.borderColor,
    outline: [css.outlineStyle, css.outlineWidth, css.outlineOffset, css.outlineColor],
    glowColors: [...css.boxShadow.matchAll(/((?:rgba?|color)\([^)]+\)) 0px 0px ([\d.]+)px [\d.]+px/g)]
      .filter(match => Number(match[2]) > 0)
      .map(([_, color]) => {
        const ctx = new OffscreenCanvas(1, 1).getContext('2d')
        ctx.fillStyle = color
        ctx.fillRect(0, 0, 1, 1)
        return [...ctx.getImageData(0, 0, 1, 1).data]
      }),
    environment: css.getPropertyValue('--eu-glass-environment'),
    shadow: css.boxShadow, filter: css.backdropFilter, background: css.backgroundColor, durations: css.transitionDuration,
  }
}

async function checkPointerLight(page, title) {
  const layer = page.locator('.eu-suite-glass > .dk-light-overlay')
  const field = page.locator('.eu-suite-wallpaper .eu-scene-light[data-on]')
  const patch = title.locator('..').locator(':scope > canvas.dk-material-light')
  const box = await title.boundingBox()
  const border = await title.evaluate(el => getComputedStyle(el).borderColor)
  await title.hover({ position: { x: box.width * .32, y: box.height / 2 } })
  await expect(field).toHaveCount(1)
  await expect(layer).toHaveAttribute('data-on', '')
  await expect(title).toHaveCSS('border-color', border)
  await expect(patch).toHaveCount(1)
  const geometry = () => patch.evaluate(el => {
    const b = el.getBoundingClientRect()
    return { x: b.x, y: b.y, width: b.width, height: b.height, sampled: el.width * el.height }
  })
  const first = await geometry()
  assert(first.x >= box.x - 1 && first.y >= box.y - 1 && first.height <= box.height + 2)
  assert(first.sampled < 3500, 'The curved light must have a bounded local raster')
  await title.hover({ position: { x: box.width * .76, y: box.height / 2 } })
  await expect.poll(async () => (await geometry()).x).toBeGreaterThan(first.x + box.width * .34)
  const hovered = await geometry()
  await page.mouse.down()
  try {
    assert.equal(await layer.getAttribute('data-held'), null, 'A short press lit the sustained-contact source')
    await expect(layer).toHaveAttribute('data-held', '')
    await expect.poll(async () => (await geometry()).width).toBeGreaterThan(hovered.width + 18)
  } finally { await page.mouse.up() }
  await expect(layer).not.toHaveAttribute('data-held', '')
  await expect.poll(async () => Math.abs((await geometry()).width - hovered.width)).toBeLessThan(2)
  const colors = new Set()
  for (const name of ['蓝灰背景', '海蓝背景', '银灰背景']) {
    await page.getByRole('button', { name, exact: true }).click()
    await title.focus()
    await title.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)))
    colors.add(await title.evaluate(el => getComputedStyle(el).boxShadow))
    await expect(title).toHaveCSS('border-color', border)
  }
  assert.equal(colors.size, 3, 'Each gallery background should supply its own focus light')
}

async function check(mode, width, feature) {
  const height = width === 1063 ? 1200 : 740
  const context = await browser.newContext({ colorScheme: mode, viewport: { width, height }, deviceScaleFactor: 1 })
  try {
    const page = await context.newPage(), errors = []
    page.on('pageerror', error => errors.push(error.message))
    if (feature) {
      const session = await context.newCDPSession(page)
      await session.send('Emulation.setEmulatedMedia', { features: [feature] })
    }
    const url = new URL(base)
    url.hash = 'glass'
    url.searchParams.set('mode', mode)
    await page.goto(url.href)
    const title = page.getByRole('textbox', { name: '文档标题' })
    const select = page.getByRole('combobox', { name: '正文字号' })
    const search = page.getByLabel('搜索组件', { exact: true })
    await expect(title).toBeVisible()
    if (feature) assert(await page.evaluate(({ name, value }) => matchMedia('(' + name + ': ' + value + ')').matches, feature))
    const forced = feature?.name === 'forced-colors'
    const highContrast = forced || feature?.name === 'prefers-contrast'
    const solidMaterial = highContrast || feature?.name === 'prefers-reduced-transparency'
    const record = { mode, width, height, preference: feature?.name ?? 'normal', fields: {} }
    const capture = async phase => {
      if (evidence) await page.screenshot({ path: join(evidence, [mode, width, record.preference, phase].join('-') + '.png'), caret: 'hide' })
    }
    async function checkFocus(name, control, interact) {
      await control.scrollIntoViewIfNeeded()
      const before = await control.evaluate(appearance)
      await interact()
      await expect(control).toBeFocused()
      await expect(control).toHaveCSS('outline-style', highContrast ? 'solid' : 'none')
      await control.evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)))
      const after = await control.evaluate(appearance)
      assert.deepEqual(after.layout, before.layout, name + ' moved its border or content')
      assert.equal(after.filter, before.filter, name + ' replaced its backdrop')
      if (solidMaterial) assert.equal(after.filter, 'none')
      if (highContrast) {
        assert.equal(after.outline[1], '2px')
        assert.equal(after.outline[2], '-2px')
        assert.equal(after.shadow, 'none')
      } else {
        assert.match(after.shadow, /0px 0px [1-9][\d.]*px [\d.]+px$/, name + ' needs a diffuse outer focus cue')
        assert.equal(after.border, before.border, name + ' replaced the resting material border')
        assert(after.glowColors.length > 0, name + ' has no visible focus halo')
        for (const [r, g, b, alpha] of after.glowColors) {
          assert(alpha > 0 && after.environment, name + ' has no visible ambient focus color')
          assert(Math.max(r, g, b) - Math.min(r, g, b) > 2, name + ' lost the gallery background hue')
        }
        if (before.shadow !== 'none') assert(after.shadow.startsWith(before.shadow + ', '), name + ' lost its original shadow')
      }
      // The shared theme gives reduced-motion transitions a .001ms duration.
      if (feature?.name === 'prefers-reduced-motion') assert(after.durations.split(',').every(d => parseFloat(d) <= .000001))
      record.fields[name] = { before, after }
    }
    await capture('idle')
    await checkFocus('title', title, async () => { await title.click(); await page.mouse.move(0, 0) })
    await capture('focus')
    const initial = await title.inputValue()
    await title.press('Home')
    await title.press('Shift+End')
    assert.deepEqual(await title.evaluate(el => [el.selectionStart, el.selectionEnd]), [0, initial.length])
    await title.press('Backspace')
    await expect(title).toHaveAccessibleDescription(/填写标题/)
    if (!forced) {
      const errorInk = await title.locator('..').locator('.dk-error').evaluate(el => getComputedStyle(el).color)
      await expect(title).toHaveCSS('border-color', errorInk)
      if (highContrast) await expect(title).toHaveCSS('outline-color', errorInk)
      else await expect(title).not.toHaveCSS('box-shadow', record.fields.title.after.shadow)
    }
    await title.fill(initial)
    await checkFocus('size', select, () => title.press('Tab'))
    await select.press('Space')
    await expect(select).toHaveJSProperty('value', '16')
    await expect.poll(() => select.evaluate(el => el.matches(':open'))).toBe(true)
    await expect(select).toHaveCSS('box-shadow', record.fields.size.after.shadow)
    if (!highContrast) await expect(select).toHaveCSS('border-color', record.fields.size.before.border)
    await page.keyboard.press('Escape')
    await expect(select).toBeFocused()
    await select.press('Shift+Tab')
    await expect(title).toBeFocused()
    await title.press('Tab')
    await expect(select).toBeFocused()
    await expect(title).toHaveCSS('box-shadow', record.fields.title.before.shadow)
    await expect(select).toHaveCSS('box-shadow', record.fields.size.after.shadow)
    await checkFocus('search', search, async () => { await search.click(); await page.mouse.move(0, 0) })
    await search.fill('输入')
    await page.getByRole('button', { name: '清空组件搜索' }).click()
    await expect(search).toBeFocused()
    const readonly = page.getByRole('textbox', { name: '工作空间' })
    const projectName = page.getByRole('textbox', { name: '项目名称', exact: true })
    await checkFocus('workspace', readonly, () => projectName.press('Tab'))
    const saved = await readonly.inputValue()
    await readonly.press('a')
    await expect(readonly).toHaveValue(saved)
    if (!feature && width === 1063) await checkPointerLight(page, title)
    if (feature) {
      await readonly.hover()
      await expect(page.locator('.dk-light-overlay[data-on]')).toHaveCount(0)
    }
    assert.deepEqual(errors, [])
    results.push(record)
  } finally { await context.close() }
}

try {
  for (const mode of ['light', 'dark']) {
    for (const width of [1063, 320]) await check(mode, width)
  }
  for (const [name, value] of [['forced-colors', 'active'], ['prefers-reduced-transparency', 'reduce'], ['prefers-contrast', 'more'], ['prefers-reduced-motion', 'reduce']]) {
    await check('light', 320, { name, value })
  }
  const searchGestures = []
  for (const touch of [false, true]) {
    for (const reduced of [false, true]) searchGestures.push(await checkSearchGestures(browser, base, { touch, reduced }))
  }
  if (evidence) writeFileSync(join(evidence, 'search-gestures.json'), JSON.stringify(searchGestures, null, 2) + '\n')
  if (evidence) writeFileSync(join(evidence, 'focus.json'), JSON.stringify(results, null, 2) + '\n')
  console.log('Glass field focus passed in ' + results.length + ' focus and ' + searchGestures.length + ' search gesture scenarios.')
} finally { await browser.close() }
