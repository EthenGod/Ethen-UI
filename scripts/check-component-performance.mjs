import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'

// Run against two already built production galleries, not the development server.
// node scripts/check-component-performance.mjs BASELINE CANDIDATE [PAIRS=3]
const [base, candidate, count = '3'] = process.argv.slice(2)
assert(base && candidate && /^\d+$/.test(count) && +count > 0)
const launch = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
const visual = process.env.ETHEN_PERF_SCREENSHOTS
if (visual) mkdirSync(visual, { recursive: true })
const browser = await chromium.launch(launch ? { executablePath: launch } : {})
const button = (scope, name) => scope.getByRole('button', { name, exact: true })
const press = (scope, name, key = 'Enter') => button(scope, name).press(key)
const checkText = (scope, value) => expect(scope.getByText(value, { exact: true }).first()).toBeVisible()
const flip = async (scope, role, name, attribute) => {
  const control = scope.getByRole(role, { name, exact: true })
  const before = await control.getAttribute(attribute)
  await control.press('Space')
  await expect(control).toHaveAttribute(attribute, before === 'true' ? 'false' : 'true')
}
const useField = async scope => {
  const input = scope.getByRole('textbox', { name: '项目名称', exact: true })
  await input.fill('')
  await checkText(scope, '请输入项目名称')
  await input.fill('Ethen UI – benchmark')
}
const changeRange = async (scope, name) => {
  const range = scope.getByRole('slider', { name, exact: true })
  const property = await range.getAttribute('aria-valuenow') === null ? 'value' : 'aria-valuenow'
  const value = () => property === 'value' ? range.inputValue() : range.getAttribute(property)
  const before = await value()
  await range.press('ArrowRight')
  await expect.poll(value).not.toBe(before)
}
const modal = (trigger, title, role = 'dialog') => async (scope, page) => {
  await press(scope, trigger)
  await expect(page.getByRole(role, { name: title, exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole(role, { name: title, exact: true })).not.toBeVisible()
}
const select = (label, option) => async (scope, page) => {
  const field = scope.getByRole('button', { name: new RegExp(label) }).or(scope.getByRole('combobox', { name: new RegExp(label) })).first()
  await field.press('Enter')
  const choice = page.getByRole('option', { name: option })
  await expect(choice).toBeVisible()
  await choice.click()
  await expect(choice).not.toBeVisible()
}
const skeleton = async scope => {
  await press(scope, '查看骨架')
  await expect(scope.locator('[aria-busy="true"]')).toBeVisible()
  await press(scope, '查看封面')
  await expect(scope.locator('[aria-busy="false"]')).toBeVisible()
}
const spotlight = async (scope, page) => {
  await page.keyboard.press('Control+k')
  const input = page.getByRole('textbox', { name: '全局搜索', exact: true })
  await expect(input).toBeFocused()
  await input.fill('滑块')
  await expect(page.getByRole('option').filter({ hasText: '滑块' }).first()).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Escape')
  await expect(input).not.toBeVisible()
}
const inline = async (scope, page) => {
  const input = page.getByRole('combobox', { name: '搜索组件', exact: true })
  await input.fill('滑块')
  await expect(page.locator('[data-component]').filter({ hasText: '滑块' }).first()).toBeVisible()
  await input.press('ArrowDown')
  await input.press('Escape')
  await input.fill('')
  await input.press('Escape')
}
const menu = async (scope, page) => {
  await press(scope, '更多照片操作', 'ArrowDown')
  await page.getByRole('menuitem', { name: '收藏照片' }).press('Enter')
  await expect(scope.getByLabel('已收藏')).toHaveCount(1)
}
const table = async scope => {
  await press(scope, '张数')
  await expect(scope.locator('tbody tr').first()).toHaveText('街景32')
}
const dates = async (scope, page) => {
  const field = scope.locator('input[hidden][name=opening]')
  const tomorrow = new Date(await field.inputValue())
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1)
  await scope.locator('.eu-date-open').press('Enter')
  await expect(page.locator('.eu-day[data-selected]')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await expect(field).toHaveValue(tomorrow.toISOString().slice(0, 10))
}
const navigation = async scope => {
  await press(scope, '下一页')
  await expect(scope.getByRole('status')).toContainText('风口')
}
const scenarios = {
  default: {
    buttons: async scope => flip(scope, 'button', '收藏', 'aria-pressed'),
    fields: useField,
    selection: async scope => {
      const toggle = scope.getByRole('switch', { name: '桌面通知', exact: true })
      const checked = await toggle.isChecked()
      await toggle.press('Space')
      assert.notEqual(await toggle.isChecked(), checked)
      const check = scope.getByRole('checkbox', { name: '开发', exact: true })
      await check.press('Space')
      await expect(check).toBeChecked()
    },
    select: select('强调色', /松石绿/),
    tabs: async scope => {
      await scope.getByRole('tab', { name: '浏览', exact: true }).press('Enter')
      await checkText(scope, '颜色与间距')
    },
    accordion: async scope => { await press(scope, '交互与动效'); await expect(button(scope, '交互与动效')).toHaveAttribute('aria-expanded', 'true') },
    modal: modal('打开弹窗', '新建项目'),
    popover: async (scope, page) => {
      await press(scope, '点开浮层')
      await button(page, '绿色').press('Enter')
      await checkText(scope, '当前选择：绿色')
      await page.keyboard.press('Escape')
    },
    feedback: async scope => { await press(scope, '提醒'); await checkText(scope, '有未保存的更改') },
    card: async scope => flip(scope, 'button', '关注', 'aria-pressed'),
    slider: scope => changeRange(scope, '音量'),
    resizable: async scope => {
      const handle = scope.getByRole('separator', { name: '调整演示分栏宽度' })
      const before = await handle.getAttribute('aria-valuenow')
      await handle.press('ArrowRight')
      await expect.poll(() => handle.getAttribute('aria-valuenow')).not.toBe(before)
    },
    menu, table, dates, navigation,
    skeleton,
    spotlight,
    inline,
  },
  glass: {
    'glass-buttons': async scope => { await press(scope, '添加到项目'); await expect(button(scope, '已添加')).toBeVisible() },
    'glass-fields': useField,
    'glass-select': select('导出画质', /高清/),
    'glass-switch': async scope => {
      const control = scope.getByRole('switch', { name: '无线连接', exact: true })
      const checked = await control.isChecked()
      await control.press('Space')
      assert.notEqual(await control.isChecked(), checked)
    },
    'glass-slider': scope => changeRange(scope, '音量'),
    'glass-segmented': async scope => {
      await scope.getByText('月', { exact: true }).click()
      await expect(scope.getByRole('radio', { name: '月', exact: true })).toBeChecked()
    },
    'glass-surface': async scope => flip(scope, 'button', '收藏 Ethen UI', 'aria-pressed'),
    'glass-dialog': modal('新建项目', '新建项目'),
    'glass-sheet': modal('打开侧边面板', '外观与偏好'),
    'glass-tooltip': async (scope, page) => {
      await button(scope, '组件信息').focus()
      await expect(page.getByRole('tooltip').filter({ hasText: '查看组件信息' })).toBeVisible()
      await page.keyboard.press('Tab')
    },
    'glass-menu': menu, 'glass-table': table, 'glass-dates': dates,
    'glass-navigation': navigation,
    'glass-skeleton': skeleton,
    spotlight,
    inline,
  },
}
const tick = page => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
const values = async session => Object.fromEntries((await session.send('Performance.getMetrics')).metrics.map(({ name, value }) => [name, value]))
const statKeys = ['TaskDuration', 'ScriptDuration', 'LayoutDuration', 'RecalcStyleDuration']
async function run(root, style, pair, side) {
  const context = await browser.newContext({ viewport: { width: 1221, height: 1000 }, colorScheme: 'dark', reducedMotion: visual ? 'reduce' : 'no-preference' })
  try {
    const page = await context.newPage()
    const cdp = await context.newCDPSession(page)
    await cdp.send('Performance.enable')
    const url = new URL(root)
    url.hash = style
    url.searchParams.set('mode', 'dark')
    await page.goto(url.href)
    await expect(page.locator('[data-component]')).toHaveCount(Object.keys(scenarios[style]).length - 2)
    const ids = await page.locator('[data-component]').evaluateAll(els => els.map(node => node.getAttribute('data-component')))
    assert.deepEqual([...ids].sort(), Object.keys(scenarios[style]).filter(id => !['spotlight','inline'].includes(id)).sort(), 'every gallery card must have a recorded interaction')
    const results = {}
    for (const [name, action] of Object.entries(scenarios[style])) {
      const card = ids.includes(name) ? page.locator('[data-component="' + name + '"]') : page.locator('main')
      await card.first().evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await tick(page)
      await page.waitForTimeout(220)
      if (visual && pair === 0 && ids.includes(name)) {
        await card.locator('.eu-suite-stage').screenshot({ path: join(visual, side + '-' + style + '-' + name + '.png'), animations: 'disabled' })
      }
      const before = await values(cdp)
      try { await action(card, page) } catch (error) { throw new Error(style + '/' + name + ' pair ' + pair, { cause: error }) }
      await tick(page)
      const after = await values(cdp)
      results[name] = Object.fromEntries(statKeys.map(key => [key, (after[key] - before[key]) * 1000]))
    }
    return results
  } finally { await context.close() }
}
const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]
try {
  const samples = []
  for (let pair = 0; pair < +count; pair++) {
    const row = {}
    const sides = Object.entries({ base, candidate })
    if (pair % 2) sides.reverse()
    for (const [side, root] of sides) {
      row[side] = {}
      for (const style of Object.keys(scenarios)) row[side][style] = await run(root, style, pair, side)
    }
    samples.push(row)
    process.stderr.write('completed pair ' + (pair + 1) + '\n')
  }
  const medianMs = Object.fromEntries(Object.entries(scenarios).map(([style, items]) => [
    style, Object.fromEntries(Object.keys(items).map(name => [name, Object.fromEntries(['base', 'candidate'].map(side => [
      side, Object.fromEntries(statKeys.map(k => [k, median(samples.map(row => row[side][style][name][k]))])),
    ]))])),
  ]))
  console.log(JSON.stringify({ browser: browser.version(), pairs: +count, reducedMotion: Boolean(visual), units: 'cumulative renderer CPU milliseconds; not input-to-display delay or GPU time', medianMs, samples }, null, 2))
} finally { await browser.close() }
