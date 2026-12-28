import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, expect } from '@playwright/test'

import { captureOptions, settledFrame } from './design-screenshot.mjs'
import { interfaceFontSizes, measureType } from './design-type-measure.mjs'
import { captureBuild } from './design-capture-build.mjs'

const [base = 'http://127.0.0.1:4184/review/', phase = 'after', checkout = '.', output = 'artifacts/design-audit'] = process.argv.slice(2)
assert(['before', 'after'].includes(phase))
const dir = resolve(output, phase)
mkdirSync(dir, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined })
const report = { shots: [], cases: [], errors: [], themes: [], overrides: [], typography: [], geometry: [] }
async function shoot(page, name, fullPage = false) {
  await settledFrame(page)
  report.typography.push({ name, ...await page.evaluate(measureType) })
  await page.screenshot({ path: join(dir, name + '.jpg'), quality: 85, type: 'jpeg', fullPage, caret: 'hide' })
  report.shots.push(name + '.jpg')
}
async function open(page, id, mode, extras = '') {
  await page.goto(base + '?case=' + id + '&mode=' + mode + extras)
  await expect(page.locator('[data-review-case]')).toHaveAttribute('data-review-case', id)
}
async function exercise(page, id, shot, touch, size, mode) {
  const content = page.locator('[data-review-case]')
  const role = (type, name) => content.getByRole(type, name ? { name } : {})
  const button = name => role('button', name)
  const press = locator => touch ? locator.tap() : locator.click()
  const dialog = page.getByRole('dialog')
  const close = async () => { await page.keyboard.press('Escape'); await expect(dialog).toHaveCount(0) }
  async function keyboardHint(target, name) {
    // Start from the preceding focus stop so the trigger receives a real Tab.
    await target.focus()
    await page.keyboard.press('Shift+Tab')
    const tip = page.getByRole('tooltip', { name, exact: true })
    await expect(tip).toHaveCount(0)
    // React Aria dismisses hints on scroll. From the prior focus stop, put
    // the next trigger on screen before Tab so the inspection reads a live hint.
    await target.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
    await page.keyboard.press('Tab')
    await expect(target).toBeFocused()
    await expect(tip).toBeVisible()
    await expect(target).toHaveAttribute('aria-describedby', await tip.getAttribute('id'))
    return tip
  }
  async function checkHintGroup(first, firstLabel, second, secondLabel) {
    const nextHint = page.getByRole('tooltip', { name: secondLabel, exact: true })
    if (size === 'wide') {
      await first.scrollIntoViewIfNeeded()
      await page.mouse.move(0, 0)
      await first.hover()
      const firstHint = page.getByRole('tooltip', { name: firstLabel, exact: true })
      await expect(firstHint).toHaveCSS('opacity', '1')
      const original = await firstHint.elementHandle()
      try {
        await second.hover()
        await expect(nextHint).toBeVisible()
        assert(await nextHint.evaluate((node, previous) => node === previous, original), 'Adjacent hover targets must share the tooltip')
      } finally { await original.dispose() }
      await page.mouse.move(0, 0)
      await expect(page.getByRole('tooltip')).toHaveCount(0)
    }
    await keyboardHint(first, firstLabel)
    await page.keyboard.press('Tab')
    await expect(second).toBeFocused()
    await expect(nextHint).toBeVisible()
    await expect(second).toHaveAttribute('aria-describedby', await nextHint.getAttribute('id'))
    await page.keyboard.press('Escape')
    await expect(nextHint).toHaveCount(0)
  }
  const next = async key => { const input = role(key).first(); await input.focus(); await input.press('ArrowRight') }
  if (id.startsWith('glass-glass-') || id === 'guide-glass') {
    const modes = await content.locator('.eu-glass-theme').evaluateAll(nodes => nodes.map(n => n.dataset.dkMode))
    report.geometry.push({ shot, glassModes: modes })
    if (phase === 'after') assert(modes.length && modes.every(m => m === mode), 'Copied glass program theme')
  }
  if (id.endsWith('inline-and-global')) {
    const field = content.getByRole('combobox', { name: '筛选项目' })
    await field.fill('标签')
    await expect(content.getByRole('option')).toHaveCount(1)
    await field.press('Escape')
    await press(button('全局搜索'))
    await dialog.getByRole('textbox', { name: '全局搜索', exact: true }).fill('输入')
    await expect(dialog.getByRole('option')).toHaveCount(1)
    await dialog.getByRole('textbox', { name: '全局搜索', exact: true }).press('Enter')
    await expect(content.getByRole('status').last()).toHaveText('输入框')
  } else if (id.endsWith('-cover-sample')) {
    await role('textbox').fill('复核影集'); await press(button('预览封面')); await expect(content.locator('output')).toHaveText('复核影集')
  } else if (id === 'paged-list') {
    const status = role('status')
    const next = button('下一页')
    await next.press('Enter')
    await expect(content.getByText('记录 11', { exact: true })).toBeVisible()
    const third = button('第 3 页，共 3 页')
    await third.press('Enter')
    await button('显示 20 条').evaluate(el => el.click())
    await expect(button('第 2 页，共 2 页')).toBeFocused()
    await expect(status).toHaveText('第 2 / 2 页，共 20 条')
    await button('显示 25 条').press('Enter')
    await third.press('Enter')
    const filter = role('textbox', '筛选记录')
    await filter.fill('筛选')
    await expect(filter).toBeFocused()
    await expect(status).toHaveText('第 2 / 2 页，共 20 条')
    await filter.clear()
    for (const total of [6, 0]) {
      await next.focus()
      // Simulate a data refresh without moving keyboard focus to the host.
      await button('显示 ' + total + ' 条').evaluate(el => el.click())
      await expect(next).toHaveCount(0)
      await expect(role('link', '目录')).toBeFocused()
      await expect(status).toHaveText(total ? '第 1 / 1 页，共 6 条' : '暂无内容')
      await expect(status).toHaveAttribute('aria-atomic', 'true')
      await button('显示 25 条').press('Enter')
    }
    await button('显示 0 条').press('Enter')
    await expect(button('显示 0 条')).toBeFocused()
    await expect(content.locator('section')).not.toContainText('没有记录')
    await expect(status).toHaveText('暂无内容')
  } else if (id.startsWith('readme-') || id === 'starter') {
    await role('textbox', '显示名称').fill('巡检'); await role('switch').press('Space')
    await press(button(id === 'starter' ? '保存设置' : '保存'))
    await expect(role('status').filter({ hasText: /保存|巡检/ }).first()).toBeVisible()
  } else if (id.startsWith('guide-')) {
    const alert = page.waitForEvent('dialog'); await Promise.all([alert.then(async d => { assert.equal(d.message(), '已完成'); await d.accept() }), press(button('继续'))])
  } else if (['manual-glass', 'default-modal', 'default-popover', 'glass-glass-dialog', 'glass-glass-sheet'].includes(id)) {
    if (id === 'manual-glass' && (phase === 'after' || await button('归档下一批').count())) {
      const number = content.locator('.eu-animated-number')
      const spoken = number.locator('.eu-motion-sr-only')
      await expect(spoken).toHaveCSS('position', 'absolute')
      await expect(spoken).toHaveText('23')
      await press(button('归档下一批'))
      await expect(spoken).toHaveText('31')
      await expect(number.locator('[aria-hidden=true]')).toHaveText('31')
    }
    const trigger = button(({ 'manual-glass': '打开详情', 'default-modal': '打开弹窗', 'default-popover': '点开浮层', 'glass-glass-dialog': '新建项目', 'glass-glass-sheet': '打开偏好' })[id])
    if (id === 'default-popover' && phase === 'after') {
      await checkHintGroup(button('悬停提示'), '键盘聚焦时也会显示', trigger, '选择强调色')
    }
    await press(trigger); await expect(dialog).toBeVisible()
    if (await dialog.getByRole('textbox').count()) await dialog.getByRole('textbox').fill('复核')
    await shoot(page, shot + '-open'); await close(); await expect(trigger).toBeFocused()
  } else if (['default-buttons', 'glass-glass-buttons'].includes(id)) {
    const action = button().first()
    const width = () => action.evaluate(el => el.offsetWidth)
    const initial = await width()
    await press(action)
    if (phase === 'after') {
      assert.equal(await width(), initial, 'Activating the example must preserve its layout width')
      // Capture the pending state before waiting for the final label.
      return async () => {
        await expect(action).toHaveText(id === 'default-buttons' ? '完成，再试一次' : '已添加')
        assert.equal(await width(), initial, 'The final label must fit the reserved space')
      }
    }
  } else if (['default-card', 'default-feedback'].includes(id)) {
    await press(button().first())
  } else if (id === 'default-accordion') {
    await press(button().first()); await expect(button().first()).toHaveAttribute('aria-expanded', 'false')
  } else if (id === 'default-fields' || id === 'glass-glass-fields' || id === 'manual-default') {
    await role('textbox').first().fill(''); await expect(role('textbox').first()).toHaveAttribute('aria-invalid', 'true')
  } else if (id === 'default-select') {
    const picker = button().first(); await picker.press('Space'); await page.keyboard.press('End'); await page.keyboard.press('Enter')
    await expect(picker).toContainText('蔷薇粉')
  } else if (id === 'glass-glass-select') {
    const picker = role('combobox'); await picker.press('Space'); await page.keyboard.press('End'); await page.keyboard.press('Enter')
    await expect(picker).toHaveValue(await picker.locator('option').last().getAttribute('value'))
  } else if (id === 'glass-glass-switch' || id === 'default-selection') {
    const control = role('switch'); const value = await control.isChecked(); await control.press('Space'); assert.notEqual(await control.isChecked(), value)
  } else if (id === 'default-slider' || id === 'glass-glass-slider') {
    await next('slider')
  } else if (id === 'default-resizable' || id === 'manual-layout') {
    await next('separator')
  } else if (id.endsWith('-notes')) {
    const field = role('textbox', '照片说明')
    await field.fill('海岸\n退潮')
    await role('checkbox', '分享时附上说明').press('Space')
    await expect(role('checkbox', '分享时附上说明')).not.toBeChecked()
    await expect(field).toHaveValue('海岸\n退潮')
  } else if (id.endsWith('-scroll')) {
    const region = role('region', '最近影集')
    await region.press('End')
    await expect.poll(() => region.evaluate(el => el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 1)).toBe(true)
  } else if (id.endsWith('-toast')) {
    await press(button('归档影集'))
    const confirm = page.getByRole('alertdialog', { name: '归档「海岸」？' })
    await expect(confirm.getByRole('button', { name: '取消', exact: true })).toBeFocused()
    await press(confirm.getByRole('button', { name: '归档', exact: true }))
    await expect(confirm).toHaveCount(0)
    await expect(button('恢复影集')).toBeVisible()
    await press(page.getByRole('button', { name: '撤销', exact: true }))
    await expect(button('归档影集')).toBeVisible()
    await expect(page.getByRole('dialog', { name: '已恢复「海岸」' })).toBeVisible()
  } else if (id === 'glass-glass-popover') {
    await press(button('编辑说明'))
    const editor = page.getByRole('dialog', { name: '编辑照片说明' })
    await editor.getByRole('textbox').fill('堤岸和白帆')
    await press(editor.getByRole('button', { name: '保存说明' }))
    await expect(editor).toHaveCount(0)
    await expect(button('编辑说明')).toBeFocused()
    await expect(content.getByText('堤岸和白帆')).toBeVisible()
  } else if (id === 'default-tabs' || id === 'glass-glass-tabs') {
    await role('tab', '最近').press('ArrowRight')
    await expect(role('tab', '浏览')).toHaveAttribute('aria-selected', 'true')
    await page.keyboard.press('Tab')
    await expect(role('tabpanel')).toBeFocused()
    await expect(role('tabpanel')).toHaveCSS('outline-style', 'solid')
  } else if (id === 'glass-glass-segmented') {
    await role('radio').last().click(); await expect(role('radio').last()).toHaveAttribute('aria-checked', 'true')
  } else if (id === 'glass-glass-tooltip') {
    await page.keyboard.press('Tab'); await button('组件信息').focus(); await expect(page.getByRole('tooltip')).toBeVisible()
  } else if (id === 'glass-glass-surface') {
    await expect(content.getByText('灵感随时可得')).toBeVisible()
  } else if (id.endsWith('-menu')) {
    await press(button('更多'))
    await press(page.getByRole('menuitem', { name: '收藏照片' }))
    await expect(page.locator('.eu-collection-popup')).toHaveCount(0)
    await expect(button('更多')).toBeFocused()
    const area = role('group', '照片操作')
    await expect(area).toHaveText('已收藏浅滩')
    await area.press('Shift+F10')
    await expect(page.getByRole('menuitem', { name: '取消收藏' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(area).toBeFocused()
  } else if (id.endsWith('-table')) {
    const selected = role('checkbox', '选择海岸')
    const count = role('columnheader', '张数')
    const first = content.locator('tbody tr').first()
    await press(selected)
    // Quantities sort largest first. The selected record follows both reorders.
    await press(button('张数'))
    await expect(count).toHaveAttribute('aria-sort', 'descending')
    await expect(first).toHaveText('山野18')
    await expect(selected).toBeChecked()
    await press(button('张数'))
    await expect(count).toHaveAttribute('aria-sort', 'ascending')
    await expect(first).toHaveText('海岸7')
    await expect(selected).toBeChecked()
  } else if (id.endsWith('-dates')) {
    const calendar = content.locator('.eu-calendar')
    const field = content.locator('input[hidden][name=opening]')
    const month = (await field.inputValue()).slice(0, 7)
    await press(calendar.locator('.eu-day:not([data-outside-month])').filter({ hasText: /^19$/ }))
    await expect(field).toHaveValue(month + '-19')
    await press(content.locator('.eu-date-open'))
    await expect(page.locator('.eu-collection-popup .eu-day[data-selected]')).toHaveText('19')
    await page.keyboard.press('Escape')
    await expect(content.locator('.eu-date-open')).toBeFocused()
  } else if (id.endsWith('-navigation')) {
    await expect(role('link', '影集')).toHaveAttribute('href', '/albums')
    await button('下一页').press('Enter')
    await expect(role('status')).toHaveText('雪线')
    await expect(content.locator('kbd')).toHaveCount(2)
  } else if (id === 'default-skeleton' || id === 'glass-glass-skeleton') {
    const region = role('region', '封面')
    await expect(region).toHaveAttribute('aria-busy', 'true')
    const shape = region.locator(':scope > [aria-hidden=true]')
    await expect(shape).toBeVisible()
    const box = await shape.boundingBox()
    const loops = () => shape.evaluate(el => el.getAnimations({ subtree: true })
      .some(a => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity))
    await expect.poll(loops).toBe(size !== 'short')
    await page.emulateMedia({ reducedMotion: size === 'short' ? 'no-preference' : 'reduce' })
    try {
      await expect.poll(loops).toBe(size === 'short')
      assert.deepEqual(await shape.boundingBox(), box)
    } finally {
      await page.emulateMedia({ reducedMotion: size === 'short' ? 'reduce' : 'no-preference' })
    }
  } else if (id === 'motion') {
    await press(button('生成下一版')); await press(button('生成下一版')); await expect(content.getByText('当前版本 3')).toBeVisible()
  } else if (id === 'controls') {
    const radii = await content.locator('.button-group .button').evaluateAll(nodes => nodes.map(n => {
      const css = getComputedStyle(n); return [parseFloat(css.borderTopLeftRadius), parseFloat(css.borderTopRightRadius)]
    }))
    report.geometry.push({ shot, radii })
    if (phase === 'after') assert(radii.length > 1 && radii[0][0] > 0 && radii[0][1] === 0 && radii.at(-1)[0] === 0 && radii.at(-1)[1] > 0)
    await role('combobox').fill('成都'); await role('combobox').press('ArrowDown'); await role('combobox').press('Enter')
    await role('radio', '原图').press('ArrowDown'); await expect(role('radio', '预览')).toBeChecked()
    const watermark = role('checkbox', '水印'); await watermark.press('Space'); await expect(watermark).toBeChecked()
    await press(button('75%')); await expect(role('progressbar')).toHaveAttribute('aria-valuenow', '75')
    if (phase === 'after') {
      const hint = await keyboardHint(button('保存备注'), '保存当前备注')
      await page.keyboard.press('Escape')
      await expect(hint).toHaveCount(0)
    }
    await role('textbox', '备注').fill(''); await expect(button('保存备注')).toBeDisabled()
    await role('textbox', '备注').fill('沿岸校样'); await press(button('保存备注'))
  } else if (id === 'glass') {
    if (phase === 'after') {
      await checkHintGroup(button('保存'), '保存当前版本', button('查看'), '查看选中版本')
    }
    const selected = role('radio', '初版'); await selected.focus(); await selected.press('ArrowRight')
    await expect(role('radio', '终稿')).toBeFocused(); await role('switch').press('Space'); await expect(button('保存')).toHaveAttribute('aria-busy', 'true')
  } else if (id === 'settings') {
    const field = role('textbox', '项目名称'); const initial = await field.inputValue()
    await field.fill('临时名称'); await press(button('重置')); await expect(field).toHaveValue(initial)
    await field.fill(''); await press(button('保存设置'))
    if (phase === 'after') await expect(content.locator('.eu-page-header')).toContainText('正在保存')
    await expect(role('alert')).toContainText('请填写名称')
    if (phase === 'after') await expect(content.locator('.eu-page-header')).toContainText('保存失败')
    await shoot(page, shot + '-error'); await field.fill('沿岸校样'); await press(button('保存设置'))
    if (phase === 'after') {
      await expect(content.locator('.eu-settings-badge')).toHaveText('已同步')
      await expect(content.locator('.eu-settings-footer [role=status]')).toHaveCount(0)
    } else await expect(content.getByText('所有更改已保存')).toBeVisible()
  } else if (id === 'list') {
    const row = await content.locator('.eu-data-row').last().evaluate(el => ({ client:el.clientWidth, scroll:el.scrollWidth }))
    report.geometry.push({ shot, row })
    if (phase === 'after') assert(row.scroll <= row.client + 1, 'Long file name must wrap')
    if (size === 'short') {
      const toggle = button('展开导航')
      await toggle.click()
      const nav = content.locator('.eu-app-sidebar')
      const last = nav.getByRole('button').last()
      await nav.getByRole('button').first().focus()
      for (let i = 1; i < await nav.getByRole('button').count(); i++) await page.keyboard.press('Tab')
      await expect(last).toBeFocused()
      const menu = await nav.evaluate(n => ({ height:n.clientHeight, content:n.scrollHeight, position:n.scrollTop, overflow:getComputedStyle(n).overflowY }))
      report.geometry.push({ shot, menu })
      if (phase === 'after') {
        assert.equal(menu.overflow, 'auto')
        const box = await last.boundingBox()
        assert(box.y >= 0 && box.y + box.height <= page.viewportSize().height + 1, 'Final navigation item is visible')
      }
      await shoot(page, shot + '-navigation'); await page.keyboard.press('Escape')
      await expect(toggle).toBeFocused()
    }
    const trigger = button('小巴哈马浅滩')
    await press(trigger); await expect(dialog).toBeVisible(); await shoot(page, shot + '-drawer'); await close(); await expect(trigger).toBeFocused()
    const state = role('combobox', '测试列表状态')
    const current = await trigger.elementHandle()
    await state.selectOption('refreshing')
    await expect(content.locator('.eu-data-results')).toHaveAttribute('aria-busy', 'true')
    await expect(trigger).toBeVisible()
    await state.selectOption('ready')
    await expect(content.locator('.eu-data-results')).toHaveAttribute('aria-busy', 'false')
    assert(await trigger.evaluate((row, before) => row === before, current))
    await current.dispose()
    for (const value of ['loading','empty','error']) {
      await state.selectOption(value); await shoot(page, shot + '-' + value)
    }
    const search = content.locator('input[type="search"]')
    const recover = async action => {
      if (touch) await action.tap()
      else await action.press('Enter')
      await expect(trigger).toBeVisible()
      if (touch) await expect(search).not.toBeFocused()
      else await expect(search).toBeFocused()
    }
    await recover(button(/重试/))
    await search.fill('无匹配')
    await recover(button('清除筛选'))
  } else throw new Error('Map the new review case: ' + id)
}
try {
  const verify = () => captureBuild(browser, new URL('../', base), checkout, ['index.html', 'review/index.html'])
  const build = await verify()
  for (const [size, width, height, mode] of [['wide', 1180, 780, 'light'], ['narrow', 320, 700, 'dark'], ['short', 640, 340, 'light']]) {
    const context = await browser.newContext({ ...captureOptions, viewport: { width, height }, colorScheme: mode, reducedMotion: size === 'short' ? 'reduce' : 'no-preference', hasTouch: size === 'narrow' })
    const page = await context.newPage()
    page.setDefaultTimeout(3500)
    page.on('pageerror', err => report.errors.push(err.message))
    await open(page, 'controls', mode)
    const ids = await page.getByRole('combobox', { name: '巡检项目' }).locator('option').evaluateAll(options => options.map(o => o.value))
    for (const id of ids) {
      const name = ['fixture', size, id].join('-')
      try {
        await open(page, id, mode)
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        await shoot(page, name, ['controls','settings','glass'].includes(id))
        if (phase === 'after') assert(overflow <= 1, id + ' has horizontal overflow')
        const finish = await exercise(page, id, name, size === 'narrow', size, mode)
        await shoot(page, name + '-state')
        await finish?.()
        report.cases.push({ size, id, overflow, passed: true })
      } catch (error) {
        report.cases.push({ size, id, passed: false, detail: error.message.slice(0, 480) })
        console.error('FAIL', size, id, error.message.slice(0, 220))
      }
    }
    console.log(size, ids.length, 'cases')
    await context.close()
  }
  const p = await browser.newPage({ ...captureOptions, viewport: { width: 780, height: 820 } })
  for (const mode of ['light','dark']) for (const density of ['comfortable','compact']) for (const accent of ['blue','indigo','teal','rose']) {
    await open(p, 'controls', mode, '&density=' + density + '&accent=' + accent)
    await expect(p.locator('[data-theme-probe]')).toContainText([mode,accent,density,'主题浮层宿主'].join(' / '))
    report.themes.push({ mode, density, accent, controls: await p.locator('.combo-box__input-group, .textarea, .button, [role="progressbar"]').evaluateAll(els => els.map(el => ({ cls: el.className, height: el.getBoundingClientRect().height }))) })
    await shoot(p, ['theme',mode,density,accent].join('-'))
  }
  for (const mode of ['light','dark']) {
    await open(p, 'glass', mode, '&static'); await shoot(p, 'glass-static-' + mode)
    await p.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' })
    await open(p, 'glass', mode, '&reduced'); await shoot(p, 'glass-forced-' + mode)
    await p.emulateMedia({ forcedColors: 'none', reducedMotion: 'no-preference' })
  }
  const standalone = Object.keys((await import('./design-coverage.mjs')).cases).filter(id =>
    !id.endsWith('-cover-sample') && /^(default-|glass-glass-|readme-|guide-)/.test(id))
  for (const mode of ['light','dark']) {
    await p.emulateMedia({ colorScheme: mode === 'light' ? 'dark' : 'light' })
    for (const id of standalone) {
      await open(p, id, mode)
      const roots = p.locator('[data-review-case] :is(.eu-theme,.eu-glass-theme)')
      const actual = await roots.evaluateAll(nodes => nodes.map(n => n.dataset.dkMode || n.dataset.euMode))
      report.overrides.push({ id, requested: mode, actual })
      if (phase === 'after') assert(actual.length && actual.every(value => value === mode), id + ' manual appearance override')
    }
  }
  await p.close()
  if (phase === 'after') {
    const bad = report.typography.filter(m => m.pageOverflow > 1 || m.clipped.length ||
      Object.keys(m.sizes).some(n => !interfaceFontSizes.includes(Number(n))))
    assert.equal(bad.length, 0, bad.slice(0, 8).map(m => m.name).join(', '))
  }
  assert.deepEqual(await verify(), build)
  writeFileSync(join(dir, 'fixtures.json'), JSON.stringify({ ...build, interfaceFontSizes, ...report }, null, 2) + '\n')
} finally { await browser.close() }
console.log(report.cases.filter(c => c.passed).length, '/', report.cases.length, 'passed;', report.shots.length, 'screenshots')
if (report.cases.some(c => !c.passed) || report.errors.length) process.exitCode = 1
