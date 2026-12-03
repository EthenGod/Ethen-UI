import assert from 'node:assert/strict'
import { existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { settledFrame } from './design-screenshot.mjs'

const [entry = 'http://127.0.0.1:4184/', output = 'artifacts/glass-actions', phase = 'after'] = process.argv.slice(2)
assert(['before', 'after'].includes(phase))
const dir = existsSync(entry) ? realpathSync(entry) : null
const origin = dir ? 'https://gallery.test/' : entry
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, ignoreDefaultArgs: ['--hide-scrollbars'] })
const results = { browser: browser.version(), phase, cases: [] }
mkdirSync(output, { recursive: true })

// Return over the original button before releasing: a drag must leave the draft open.
async function pullAction(page, button, cdp, reduced) {
  const box = await button.boundingBox()
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const touchEvent = (type, point) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] })
  const move = (x, y) => cdp ? touchEvent('touchMove', { x, y }) : page.mouse.move(x, y)
  const read = () => button.evaluate(el => {
    const style = getComputedStyle(el)
    return { dx: parseFloat(style.translate) || 0, scale: parseFloat(style.scale) || 1 }
  })
  if (cdp) await touchEvent('touchStart', point)
  else {
    await page.mouse.move(point.x, point.y)
    await page.mouse.down()
  }
  if (!reduced) await expect.poll(async () => (await read()).scale).toBeGreaterThan(1.005)
  for (let step = 1; step <= 4; step++) await move(point.x - 15 * step, point.y)
  const drag = await read()
  if (reduced) assert.deepEqual(drag, { dx: 0, scale: 1 })
  else {
    assert(drag.dx < -1 && drag.dx >= -2.51, 'The action must follow the Kit rubber band')
    await expect(button).toHaveAttribute('data-dk-glass-dragging', '')
  }
  await move(point.x, point.y)
  if (cdp) await touchEvent('touchEnd')
  else await page.mouse.up()
  await expect(button).not.toHaveAttribute('data-dk-glass-contact', '')
  await expect(button).not.toHaveAttribute('data-dk-glass-motion', '')
  await expect(button).toBeVisible()
  assert.deepEqual(await read(), { dx: 0, scale: 1 })
  return drag
}

async function inspect({ triggerName, title, actions, sample = false, library = 'glass', mode = 'dark', width = 1063, height = 1200, touch = false, reduced = false }) {
  const page = await browser.newPage({ viewport: { width, height }, colorScheme: mode, hasTouch: touch, reducedMotion: reduced && touch ? 'reduce' : 'no-preference' })
  try {
    if (dir) await page.route(origin + '**', route => {
      const name = decodeURIComponent(new URL(route.request().url()).pathname).slice(1) || 'index.html'
      const file = resolve(dir, name)
      return file.startsWith(dir + sep) && existsSync(file) ? route.fulfill({ path: file }) : route.fulfill({ status: 404 })
    })
    await page.goto(origin + (sample ? '?sample&' : '?') + 'mode=' + mode + (reduced && !touch ? '&motion=reduced' : '') + '#' + library)
    const button = name => page.getByRole('button', { name, exact: true })
    const opener = button(triggerName), dialog = page.getByRole('dialog', { name: title, exact: true })
    const press = element => touch ? element.tap() : element.click()
    await press(opener)
    await expect(dialog).toBeVisible()
    await page.mouse.move(5, 5)
    await settledFrame(page)
    const measurements = await dialog.evaluate(node => {
      const panel = node.closest('.dk-dialog, .eu-dialog-panel')
      const footer = panel.querySelector('.dk-dialog-actions, .drawer__footer, .modal__footer')
      const body = panel.querySelector('.dk-dialog-body, .drawer__body, .modal__body')
      const group = [...(footer?.querySelectorAll('button') ?? [])]
      const rect = panel.getBoundingClientRect(), last = group.at(-1)?.getBoundingClientRect()
      const proof = body?.querySelector('.eu-reading-proof')
      return {
        buttons: group.map(el => el.textContent.trim()), hasFooter: Boolean(footer),
        right: last && rect.right - last.right, bottom: last && rect.bottom - last.bottom,
        buttonRects: group.map(el => el.getBoundingClientRect().toJSON()),
        rule: footer && getComputedStyle(footer).borderBlockStartWidth,
        proofRule: proof && getComputedStyle(proof).borderBlockStartWidth,
        frame: { border: getComputedStyle(panel).borderRightWidth, radius: getComputedStyle(panel).borderBottomRightRadius },
        overflow: body ? body.scrollHeight - body.clientHeight : 0,
      }
    })
    const name = [library, mode, title, width + 'x' + height].join('-') + (reduced ? '-reduced' : '')
    const record = { name, ...measurements }
    results.cases.push(record)
    assert.deepEqual(measurements.buttons, actions)
    assert.equal(measurements.hasFooter, actions.length > 0)
    for (const r of measurements.buttonRects) {
      assert(r.width >= 24 && r.height >= 24 && r.left >= 0 && r.top >= 0 && r.right <= width && r.bottom <= height, name)
    }
    if (library === 'glass' && actions.length && phase === 'after') {
      assert.equal(measurements.rule, '0px', name + ' action rule')
      assert(Math.abs(measurements.right - measurements.bottom) < 1, name + ' balanced end and bottom inset')
      assert(parseFloat(measurements.frame.radius) > 0 && parseFloat(measurements.frame.border) > 0, name + ' material outline')
    }
    if (title === '版面设置') {
      if (library === 'glass') assert.equal(measurements.proofRule, '1px', 'keep the reading preview divider')
      if (height < 450) {
        assert(measurements.overflow > 0, name + ' scrollable content')
        const body = dialog.locator('.dk-dialog-body, .drawer__body')
        const footerButton = dialog.getByRole('button', { name: '应用排版' })
        const before = await footerButton.boundingBox(), docY = await page.evaluate(() => scrollY)
        await body.focus()
        await page.keyboard.press('End')
        await expect.poll(() => body.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
        assert.deepEqual(await footerButton.boundingBox(), before, name + ' pinned actions')
        assert.equal(await page.evaluate(() => scrollY), docY, name + ' nested scroll')
      }
    }
    await page.screenshot({ path: join(output, name + '.png'), caret: 'hide' })
    if (title === '版面设置') {
      if (library === 'glass' && phase === 'after') {
        const cdp = touch ? await page.context().newCDPSession(page) : null
        record.pulls = []
        for (const action of actions) {
          record.pulls.push(await pullAction(page, dialog.getByRole('button', { name: action, exact: true }), cdp, reduced))
        }
        await cdp?.detach()
      }
      const caption = dialog.getByRole('switch', { name: '显示图片署名' })
      const proof = page.locator('.eu-reading-spread .eu-reading-proof figcaption')
      await caption.press('Space')
      await press(button('取消'))
      await expect(opener).toBeFocused()
      await expect(proof).toBeVisible()
      await press(opener)
      await expect(caption).toBeChecked()
      await caption.press('Space')
      await press(button('应用排版'))
      await expect(proof).toHaveAttribute('aria-hidden', 'true')
    } else if (actions.length) {
      await press(dialog.getByRole('button', { name: actions.at(-1), exact: true }))
    } else {
      await page.keyboard.press('Escape')
    }
    await expect(dialog).toHaveCount(0)
    await expect(opener).toBeFocused()
  } finally { await page.close() }
}

try {
  const reading = { triggerName: '版面设置', title: '版面设置', actions: ['取消', '应用排版'] }
  for (const mode of ['dark', 'light']) await inspect({ ...reading, mode })
  for (const library of ['glass', 'default']) await inspect({ ...reading, library, width: 320, height: 360, touch: true })
  if (phase === 'after') {
    await inspect({ ...reading, width: 1226, reduced: true })
    await inspect({ ...reading, width: 320, height: 360, touch: true, reduced: true })
  }
  await inspect({ ...reading, library: 'default' })
  await inspect({ triggerName: '打开侧边面板', title: '外观与偏好', actions: ['关闭'] })
  await inspect({ triggerName: '新建项目', title: '新建项目', actions: ['完成'] })
  await inspect({ triggerName: '阅读预览', title: '阅读预览', actions: [] })
  await inspect({ triggerName: '预览封面', title: '封面预览', actions: [], sample: true })
  await inspect({ triggerName: '查看实现', title: '实现与来源', actions: [], sample: true, width: 360, height: 420 })
  results.passed = true
} finally {
  writeFileSync(join(output, 'glass-actions.json'), JSON.stringify(results, null, 2) + '\n')
  await browser.close()
}
console.log('Reading, sample and reusable glass dialogs verified.')
