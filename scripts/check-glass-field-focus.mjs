import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'

const [entry = 'out/Ethen-UI-Preview.html', evidence] = process.argv.slice(2)
const base = /^(https?|file):/.test(entry) ? new URL(entry) : pathToFileURL(resolve(entry))
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const results = []
if (evidence) mkdirSync(evidence, { recursive: true })

function appearance(el) {
  const box = el.getBoundingClientRect(), css = getComputedStyle(el)
  return {
    layout: [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight, el.clientLeft, css.paddingInline],
    rect: [box.x, box.y, box.width, box.height], border: css.borderColor,
    outline: [css.outlineStyle, css.outlineWidth, css.outlineOffset, css.outlineColor],
    shadow: css.boxShadow, filter: css.backdropFilter, background: css.backgroundColor,
  }
}

async function check(mode, width, feature) {
  const height = width === 1027 ? 1200 : 740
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
    const search = page.getByRole('searchbox', { name: '搜索组件' })
    await expect(title).toBeVisible()
    if (feature) assert(await page.evaluate(({ name, value }) => matchMedia('(' + name + ': ' + value + ')').matches, feature))
    const forced = feature?.name === 'forced-colors'
    const record = { mode, width, height, preference: feature?.name ?? 'normal', fields: {} }
    const capture = async phase => {
      if (evidence) await page.screenshot({ path: join(evidence, [mode, width, record.preference, phase].join('-') + '.png'), caret: 'hide' })
    }
    async function checkFocus(name, control, interact) {
      await control.scrollIntoViewIfNeeded()
      const before = await control.evaluate(appearance)
      await interact()
      await expect(control).toBeFocused()
      await expect(control).toHaveCSS('outline-width', forced ? '2px' : '1px')
      await expect(control).toHaveCSS('outline-offset', forced ? '-2px' : '0px')
      // Wait out the actual border transition before comparing its final color.
      const ink = await control.evaluate(el => getComputedStyle(el).outlineColor)
      if (!forced) await expect(control).toHaveCSS('border-color', ink)
      const after = await control.evaluate(appearance)
      assert.deepEqual(after.layout, before.layout, name + ' moved its border or content')
      assert.equal(after.shadow, before.shadow, name + ' replaced its material shadow')
      assert.equal(after.filter, before.filter, name + ' replaced its backdrop')
      if (feature) assert.equal(after.filter, 'none')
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
      await expect(title).toHaveCSS('outline-color', errorInk)
    }
    await title.fill(initial)
    await checkFocus('size', select, () => title.press('Tab'))
    await select.press('Space')
    await expect(select).toHaveJSProperty('value', '16')
    await expect.poll(() => select.evaluate(el => el.matches(':open'))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(select).toBeFocused()
    await checkFocus('search', search, async () => { await search.click(); await page.mouse.move(0, 0) })
    await search.fill('输入')
    await page.getByRole('button', { name: '清空组件搜索' }).click()
    await expect(search).toBeFocused()
    const readonly = page.getByRole('textbox', { name: '工作空间' })
    await readonly.click()
    const saved = await readonly.inputValue()
    await readonly.press('a')
    await expect(readonly).toHaveValue(saved)
    assert.deepEqual(errors, [])
    results.push(record)
  } finally { await context.close() }
}

try {
  for (const mode of ['light', 'dark']) {
    for (const width of [1027, 320]) await check(mode, width)
  }
  for (const [name, value] of [['forced-colors', 'active'], ['prefers-reduced-transparency', 'reduce'], ['prefers-contrast', 'more']]) {
    await check('light', 320, { name, value })
  }
  if (evidence) writeFileSync(join(evidence, 'focus.json'), JSON.stringify(results, null, 2) + '\n')
  console.log('Glass field focus passed in ' + results.length + ' gallery scenarios.')
} finally { await browser.close() }
