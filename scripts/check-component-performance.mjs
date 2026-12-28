import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { setCalendarDate } from './collections/calendar-clock.mjs'
import { comparisonArgs } from './performance/benchmark-args.mjs'
import { elapsedMs, median, rendererProbe, statKeys } from './performance/renderer-metrics.mjs'

// Run against two already built production galleries, not the development server.
// node scripts/check-component-performance.mjs BASELINE CANDIDATE [PAIRS=3] [--collections [--legacy-clock]] [--fresh-browser] [--baseline-pre-essentials]
const { baseline: base, candidate, count, values } = comparisonArgs({ options: {
  collections: { type: 'boolean', default: false },
  'legacy-clock': { type: 'boolean', default: false },
  'baseline-pre-essentials': { type: 'boolean', default: false },
  'fresh-browser': { type: 'boolean', default: false },
} })
const { collections, 'legacy-clock': legacyClock, 'fresh-browser': freshBrowser, 'baseline-pre-essentials': older } = values
// Explicitly enumerate the historical gap. Never infer the workload from
// whichever elements happen to mount: missing coverage must fail the run.
const newCards = new Set(['notes', 'scroll', 'toast', 'glass-notes', 'glass-scroll', 'glass-toast', 'glass-tabs', 'glass-popover'])
assert(!legacyClock || collections, '--legacy-clock requires --collections')
const launch = () => chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const visual = process.env.ETHEN_PERF_SCREENSHOTS
if (visual) mkdirSync(visual, { recursive: true })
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
const spotlight = async (_scope, page) => {
  await page.keyboard.press('Control+k')
  const input = page.getByRole('textbox', { name: '全局搜索', exact: true })
  await expect(input).toBeFocused()
  await input.fill('滑块')
  await expect(page.getByRole('option').filter({ hasText: '滑块' }).first()).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Escape')
  await expect(input).not.toBeVisible()
}
const inline = async (_scope, page) => {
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
// Keep the full-gallery coverage check even for this focused run. The extra
// actions use the same mounted cards as the basic keyboard scenarios.
const collectionActions = {
  menu,
  'menu-drag': async (scope, page) => {
    await button(scope, '更多照片操作').hover()
    await page.mouse.down()
    const popup = page.locator('.eu-collection-popup')
    await expect(popup).toBeVisible()
    await page.waitForTimeout(320)
    const first = await page.getByRole('menuitem').first().boundingBox()
    const last = await page.getByRole('menuitem').last().boundingBox()
    for (const box of [first, last, { ...last, x: last.x - last.width }, first, last]) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 3 })
    }
    await page.mouse.up()
    await expect(scope.getByLabel('已置顶')).toHaveCount(1)
  },
  table,
  'table-select': async scope => {
    const all = scope.getByLabel('选择全部可用行')
    await all.press('Space')
    await expect(scope.locator('tbody tr[data-selected]')).toHaveCount(4)
  },
  dates,
  'dates-edit': async (scope, page) => {
    await scope.getByRole('spinbutton').last().focus()
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowUp')
    await expect(scope.locator('input[hidden][name=opening]')).toHaveValue('2026-12-26')
  },
  'dates-browse': async (scope, page) => {
    await scope.locator('.eu-date-open').press('Enter')
    await expect(page.locator('.eu-day[data-selected]')).toBeFocused()
    await page.locator('.eu-month-title').click()
    await page.waitForTimeout(510)
    await page.locator('.eu-month-options button').nth(3).click()
    await expect(page.locator('.eu-month-title')).toContainText('4月')
    await page.waitForTimeout(510)
    await page.keyboard.press('Escape')
  },
}
const navigation = async scope => {
  await press(scope, '下一页')
  await expect(scope.getByRole('status')).toContainText('风口')
}
const notes = async scope => {
  const field = scope.getByRole('textbox', { name: '照片说明' })
  await field.fill('影集\n退潮')
  const check = scope.getByRole('checkbox', { name: '分享时附上说明' })
  await check.press('Space')
  await expect(check).not.toBeChecked()
  await expect(field).toHaveValue('影集\n退潮')
}
const tabs = async scope => {
  await scope.getByRole('tab', { name: '浏览', exact: true }).press('Enter')
  await checkText(scope, '颜色与间距')
}
const scroll = async scope => {
  const region = scope.getByRole('region', { name: '最近影集' })
  await region.press('End')
  await expect.poll(() => region.evaluate(el => el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 1)).toBe(true)
}
const toast = async (scope, page) => {
  await press(scope, '归档影集')
  const dialog = page.getByRole('alertdialog', { name: '归档「海岸」？' })
  await expect(button(dialog, '取消')).toBeFocused()
  await press(dialog, '归档')
  await expect(dialog).toHaveCount(0)
  await press(page, '撤销')
  await expect(button(scope, '归档影集')).toBeVisible()
  await press(page.getByRole('dialog', { name: '已恢复「海岸」' }), '关闭通知')
  await expect(page.locator('.eu-toast')).toHaveCount(0)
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
    tabs, notes, scroll, toast,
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
    'glass-notes': notes,
    'glass-tabs': tabs,
    'glass-scroll': scroll,
    'glass-toast': toast,
    'glass-popover': async (scope, page) => {
      await press(scope, '编辑说明')
      const editor = page.getByRole('dialog', { name: '编辑照片说明' })
      await editor.getByRole('textbox').fill('堤岸和白帆')
      await press(editor, '保存说明')
      await expect(editor).toHaveCount(0)
      await checkText(scope, '堤岸和白帆')
    },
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
async function run(browser, root, style, pair, side) {
  const context = await browser.newContext({ viewport: { width: 1221, height: 1000 }, colorScheme: 'dark', timezoneId: 'UTC', reducedMotion: visual ? 'reduce' : 'no-preference' })
  try {
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const date = '2026-12-19T10:00:00Z'
    if (legacyClock) await page.clock.setFixedTime(new Date(date))
    else await page.addInitScript(setCalendarDate, date)
    const metrics = await rendererProbe(page)
    const url = new URL(root)
    url.hash = style
    url.searchParams.set('mode', 'dark')
    await page.goto(url.href)
    const actions = Object.entries(scenarios[style])
    const common = older ? actions.filter(([name]) => !newCards.has(name)) : actions
    const expected = (side === 'base' ? common : actions).map(([name]) => name).filter(id => !['spotlight','inline'].includes(id))
    await expect(page.locator('[data-component]')).toHaveCount(expected.length)
    const ids = await page.locator('[data-component]').evaluateAll(els => els.map(node => node.getAttribute('data-component')))
    assert.deepEqual([...ids].sort(), expected.sort(), 'every gallery card must have a recorded interaction')
    const results = {}
    if (collections) {
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(600)
    }
    for (const [name, action] of collections ? Object.entries(collectionActions) : common) {
      const id = collections ? (style === 'glass' ? 'glass-' : '') + name.split('-')[0] : name
      const card = ids.includes(id) ? page.locator('[data-component="' + id + '"]') : page.locator('main')
      await card.first().evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await tick(page)
      await page.waitForTimeout(collections ? 420 : 220)
      if (visual && pair === 0 && ids.includes(id)) {
        await card.locator('.eu-suite-stage').screenshot({ path: join(visual, side + '-' + style + '-' + name + '.png'), animations: 'disabled' })
      }
      const before = await metrics()
      try { await action(card, page) } catch (error) { throw new Error(style + '/' + name + ' pair ' + pair, { cause: error }) }
      await tick(page)
      if (collections) {
        // Include closing/reordering and prevent their work leaking into the next case.
        await expect(page.locator('.eu-collection-popup')).toHaveCount(0)
        await page.waitForTimeout(420)
      }
      const after = await metrics()
      results[name] = elapsedMs(before, after)
    }
    assert.deepEqual(errors, [], 'Uncaught errors in the component gallery')
    // Sum within each run before taking the median across pairs.
    const cases = Object.values(results)
    results.total = Object.fromEntries(statKeys.map(key => [key, cases.reduce((sum, row) => sum + row[key], 0)]))
    return results
  } finally { await context.close() }
}
const shared = freshBrowser ? null : await launch()
let version
try {
  const samples = []
  for (let pair = 0; pair < count; pair++) {
    const row = {}
    const sides = Object.entries({ base, candidate })
    if (pair % 2) sides.reverse()
    for (const [side, root] of sides) {
      row[side] = {}
      for (const style of Object.keys(scenarios)) {
        const browser = shared ?? await launch()
        try {
          version = browser.version()
          row[side][style] = await run(browser, root, style, pair, side)
        } finally {
          if (!shared) await browser.close()
        }
      }
    }
    samples.push(row)
    process.stderr.write('completed pair ' + (pair + 1) + '\n')
  }
  const medianMs = Object.fromEntries(Object.entries(samples[0].base).map(([style, items]) => [
    style, Object.fromEntries(Object.keys(items).map(name => [name, Object.fromEntries(['base', 'candidate'].map(side => [
      side, Object.fromEntries(statKeys.map(k => [k, median(samples.map(row => row[side][style][name][k]))])),
    ]))])),
  ]))
  const clock = legacyClock ? 'playwright' : 'date-only'
  console.log(JSON.stringify({ browser: version, freshBrowser, pairs: count, collections, excludedCards: older ? [...newCards] : [], clock, reducedMotion: Boolean(visual), units: 'cumulative renderer milliseconds (ThreadTime is thread CPU time, TaskDuration is elapsed time in tasks), excluding GPU and presentation delay', medianMs, samples }, null, 2))
} finally { await shared?.close() }
