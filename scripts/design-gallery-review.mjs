import { gallerySize } from './gallery-inventory.mjs'
import { checkCompactTargets } from './check-input-capabilities.mjs'
// Photograph the actual production entry, inspectors and samples. Full-size JPEGs
// stay outside the package. Run once per revision with the same viewport matrix.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, expect } from '@playwright/test'

import { captureOptions, settledFrame } from './design-screenshot.mjs'
import { interfaceFontSizes, measureType } from './design-type-measure.mjs'
import { captureBuild } from './design-capture-build.mjs'

const [base = 'http://127.0.0.1:4184/', phase = 'after', checkout = '.', output = 'artifacts/design-audit'] = process.argv.slice(2)
assert(['before', 'after'].includes(phase))
const dir = resolve(output, phase)
mkdirSync(dir, { recursive: true })
const shots = []
const measurements = []
const typography = []
const errors = []
const sizes = { wide: [1440, 900], narrow: [320, 700], short: [640, 340] }
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined })
const frame = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
async function photograph(page, name, target = page) {
  await expect(page.locator('.eu-glass-overlay[data-entering], .modal__backdrop[data-entering], .drawer__backdrop[data-entering]')).toHaveCount(0)
  await settledFrame(page)
  const file = name + '.jpg'
  typography.push({ name, ...await page.evaluate(measureType) })
  await target.screenshot({ path: join(dir, file), type: 'jpeg', quality: 86, caret: 'hide' })
  shots.push(file)
}
async function panel(page, trigger, name, touch) {
  if (touch) await trigger.tap()
  else await trigger.click()
  const dialog = page.getByRole('dialog').last()
  await expect(dialog).toBeVisible()
  await photograph(page, name)
  await dialog.getByRole('button', { name: /^关闭/ }).first().click()
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
}
async function inspect(page, card, library, id) {
  const trigger = card.getByRole('button', { name: /^放大/ })
  await trigger.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('.eu-suite-enlarged')).toBeVisible()
  await photograph(page, library + '-detail-' + id, dialog)
  const usageLabel = phase === 'before' ? /^(使用代码|最小用法)$/ : '最小用法'
  await dialog.getByText(usageLabel, { exact: true }).click()
  await expect(dialog.locator('pre code')).toContainText('@ethengod/ui')
  await photograph(page, library + '-code-' + id, dialog)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
}
async function gallery(page, library, size, mode, touch) {
  const prefix = [library, size, mode].join('-')
  await page.goto(base + '?mode=light#' + library)
  const cards = page.locator('[data-component]')
  // The glass route mounts from a separate chunk after document load.
  await cards.first().waitFor({ state: 'attached' })
  await expect(cards).toHaveCount(gallerySize(library))
  if (mode === 'dark') await page.getByRole('button', { name: '切换深色模式' }).click()
  await page.locator('.eu-reading-proof img').evaluate(img => img.decode())
  await photograph(page, prefix + '-gallery')
  for (const [name, id] of [['阅读预览', 'reading'], ['版面设置', 'sheet'], ['接入项目', 'guide']]) {
    await panel(page, page.getByRole('button', { name, exact: true }), prefix + '-' + id, touch)
  }
  if (library === 'glass' && size === 'wide') {
    for (const scene of ['海蓝', '银灰', '蓝灰']) {
      await page.getByRole('button', { name: scene + '背景' }).click()
      await photograph(page, prefix + '-scene-' + ({ 海蓝: 'blue', 银灰: 'neutral', 蓝灰: 'ribbon' })[scene])
    }
  }
  for (const card of await cards.all()) {
    const id = await card.getAttribute('data-component')
    // Keep each card below the sticky bar when capturing its active optical surface.
    await card.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await frame(page)
    const measure = await card.evaluate(node => {
      const stage = node.querySelector('.eu-suite-stage').getBoundingClientRect()
      const fonts = new Set()
      const overflow = []
      for (const el of node.querySelectorAll('.eu-suite-stage *')) {
        const rect = el.getBoundingClientRect()
        if (rect.width < 5 || rect.height < 4 || el.closest('svg,[aria-hidden="true"],[style*="clip-path: inset(50%)"]') || getComputedStyle(el).visibility === 'hidden') continue
        if ([...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim())) fonts.add(getComputedStyle(el).fontSize)
        if (el.matches('button,input,select,textarea,label,[role="separator"]') && Math.max(stage.left - rect.left, rect.right - stage.right, stage.top - rect.top, rect.bottom - stage.bottom) > 1) {
          overflow.push({ tag: el.tagName, cls: el.className, text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 32) })
        }
      }
      return { fonts: [...fonts].sort(), overflow }
    })
    measurements.push({ library, size, mode, id, ...measure })
    if (phase === 'after') {
      assert.deepEqual(measure.overflow, [], prefix + ' / ' + id + ' stage bounds')
      if (id === 'resizable') assert((await card.getByRole('separator').boundingBox()).height >= 155)
      // Each compact 28px control has a transparent 44px hit area.
      if (touch) await checkCompactTargets(card.locator(':scope > :is(header,footer) > button'), 28)
    }
    if (size !== 'short') await photograph(page, prefix + '-card-' + id, card)
    if (size === 'wide' && mode === 'light') await inspect(page, card, library, id)
  }
  const search = page.getByLabel('搜索组件', { exact: true })
  await search.fill('无匹配结果 audit')
  await photograph(page, prefix + '-empty', page.locator('#components'))
  await page.getByRole('button', { name: '清空搜索', exact: true }).click()
  await expect(search).toBeFocused()
  if (size === 'narrow') {
    const field = page.getByRole('textbox', { name: '文档标题' })
    await field.fill('')
    await photograph(page, prefix + '-invalid', page.locator('.eu-reading-controls'))
  }
}
async function sample(page, library, size, mode, touch) {
  const prefix = [library, size, mode, 'sample'].join('-')
  await page.goto(base + '?sample&mode=light#' + library)
  const title = page.getByRole('textbox', { name: '封面标题' })
  await title.waitFor()
  await page.locator('.eu-proof-mat img').evaluate(img => img.decode())
  if (mode === 'dark') await page.getByRole('button', { name: '切换深色模式' }).click()
  const submit = await page.getByRole('button', { name: '预览封面' }).boundingBox()
  measurements.push({ library, size, mode, id: 'cover-action', top: submit.y, bottom: submit.y + submit.height })
  if (phase === 'after' && size === 'narrow') assert(submit.y + submit.height <= page.viewportSize().height, prefix)
  await photograph(page, prefix)
  if (size !== 'short') await photograph(page, prefix + '-form', page.locator('.eu-proof-settings'))
  await panel(page, page.getByRole('button', { name: '预览封面', exact: true }), prefix + '-modal', touch)
  await panel(page, page.getByRole('button', { name: '查看实现', exact: true }), prefix + '-drawer', touch)
  await title.fill('')
  await expect(page.getByRole('button', { name: '预览封面' })).toBeDisabled()
  await title.fill('沿岸图志')
}
try {
  const verify = () => captureBuild(browser, base, checkout, ['index.html'])
  const build = await verify()
  for (const library of ['default', 'glass']) {
    for (const [size, [width, height]] of Object.entries(sizes)) {
      for (const mode of ['light', 'dark']) {
        const touch = size === 'narrow'
        const context = await browser.newContext({ ...captureOptions, viewport: { width, height }, reducedMotion: size === 'short' ? 'reduce' : 'no-preference', hasTouch: touch })
        try {
          const page = await context.newPage()
          page.on('pageerror', error => errors.push(error.message))
          page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })
          await gallery(page, library, size, mode, touch)
          await sample(page, library, size, mode, touch)
          console.log(library, size, mode, shots.length)
        } finally { await context.close() }
      }
    }
  }
  assert.deepEqual(errors, [])
  if (phase === 'after') {
    for (const [name, size] of [['profileName', 21], ['tearoffDay', 28]]) {
      const values = typography.flatMap(frame => frame.specimens[name])
      assert(values.length && values.every(value => value === size), name + ' must be ' + size + 'px')
    }
    const missed = typography.filter(({ sizes, clipped, pageOverflow }) =>
      Object.keys(sizes).some(n => !interfaceFontSizes.includes(Number(n))) || clipped.length || pageOverflow > 1)
    assert.equal(missed.length, 0, 'Review the recorded typography and bounds for: ' + missed.slice(0, 8).map(m => m.name).join(', '))
  }
  assert.deepEqual(await verify(), build)
  writeFileSync(join(dir, 'gallery.json'), JSON.stringify({ ...build, interfaceFontSizes, shots, measurements, typography, errors }, null, 2) + '\n')
} finally { await browser.close() }
