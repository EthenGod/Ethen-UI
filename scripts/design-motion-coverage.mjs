import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { cases, coverage } from './design-coverage.mjs'

const [base = 'http://127.0.0.1:4184/', run = 'local', checkout] = process.argv.slice(2)
assert.match(run, /^[a-z0-9-]+$/i)
const root = new URL(base)
const source = checkout && resolve(checkout)
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const evidence = join('artifacts', 'motion-coverage', run)
mkdirSync(evidence, { recursive: true })

const catalog = JSON.parse(readFileSync('catalog.json', 'utf8'))
const exportsByFixture = Object.fromEntries(coverage.map(([fixture, , names]) => [fixture, names.split(' ')]))
assert.deepEqual(Object.values(exportsByFixture).flat().sort(), catalog.entries.map(entry => entry.name).sort())
const revision = source && execFileSync('git', ['-c', 'safe.directory=' + source.replaceAll('\\', '/'),
  '-C', source, 'rev-parse', '--verify', 'HEAD'], { encoding: 'utf8' }).trim()
const report = { base: root.href, revision, build: {}, browser: '', exportsByFixture, visits: [], controls: [], listStates: [], entries: [], errors: [] }

function reviewUrl(id, settings) {
  const url = new URL('review/', root)
  url.searchParams.set('case', id)
  url.searchParams.set('mode', settings.mode)
  if (settings.manual) url.searchParams.set('reduced', '1')
  return url.href
}

function effects(node) {
  return node.getAnimations({ subtree: true }).filter(a => a.playState === 'running').map(a => {
    const timing = a.effect.getTiming()
    return { name: a.animationName || a.transitionProperty || a.constructor.name,
      target: a.effect.target?.getAttribute('data-slot') || a.effect.target?.tagName,
      pseudo: a.effect.pseudoElement || null, duration: timing.duration, loop: timing.iterations === Infinity }
  })
}

async function inspectRoutes(page, settings) {
  const main = page.locator('[data-review-case]')
  const first = await page.goto(reviewUrl('controls', settings))
  assert.equal(first.status(), 200)
  const ids = await page.getByRole('combobox', { name: '巡检项目' }).locator('option').evaluateAll(rows => rows.map(row => row.value))
  assert.deepEqual(ids.sort(), Object.keys(cases).sort())
  for (const id of ids) {
    await page.goto(reviewUrl(id, settings))
    await expect(main).toHaveAttribute('data-review-case', id)
    const view = await main.evaluate(async node => {
      await document.fonts.ready
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      return { text: node.innerText.trim().slice(0, 64), controls: node.querySelectorAll('button, input, textarea, select, [role=slider]').length,
        width: document.documentElement.clientWidth, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }
    })
    assert(view.text || view.controls, 'Empty fixture ' + id)
    const active = await main.evaluate(effects)
    report.visits.push({ setting: settings.id, fixture: id, ...view, active })
    assert(view.overflow <= 1, id + ' overflows by ' + view.overflow)
    if (settings.reduced) assert(!active.some(a => a.loop), id + ' keeps looping with system reduce')
  }
}

// React Aria can wait for the software keyboard to resize the viewport. A mounted
// suggestion can have real geometry while a temporary clip hides its painted box.
async function measureOption(option) {
  return option.evaluate(async node => {
    const start = performance.now()
    let hit = false, x = 0, y = 0
    let previous = null, stableFrames = 0
    do {
      await new Promise(requestAnimationFrame)
      const r = node.getBoundingClientRect()
      x = r.x + r.width / 2
      y = r.y + r.height / 2
      const inside = node.contains(document.elementFromPoint(x, y))
      const opacity = Number(getComputedStyle(node.closest('.combo-box__popover')).opacity)
      if (inside && opacity > .98 && previous && Math.abs(x - previous.x) + Math.abs(y - previous.y) < .25) stableFrames++
      else stableFrames = 0
      previous = { x, y }
      hit = stableFrames >= 2
    } while (!hit && node.isConnected && performance.now() - start < 3500)
    return { hit, x, y, ms: Math.round(performance.now() - start) }
  })
}

async function checkControls(page, settings) {
  await page.goto(reviewUrl('controls', settings))
  const form = page.locator('[data-review-case="controls"]')
  const city = form.getByRole('combobox', { name: '城市' })
  const press = target => settings.touch ? target.tap() : target.click()
  const notes = form.getByRole('textbox', { name: '备注' })
  const selectEvidence = []
  for (const label of ['香港', '上海', '成都']) {
    // The actual trigger opens the full collection even after a prior selection.
    await press(form.getByRole('button', { name: '显示建议 城市' }))
    const option = page.getByRole('option', { name: label, exact: true })
    await expect(option).toBeAttached()
    const { hit, x, y, ms } = await measureOption(option)
    assert(hit, 'Suggestion never became pointer-targetable: ' + label)
    if (label === '上海') await page.screenshot({ path: join(evidence, 'combo-ready-' + settings.id + '.png'), caret: 'hide' })
    if (settings.touch) await page.touchscreen.tap(x, y)
    else await page.mouse.click(x, y)
    await expect(city).toHaveValue(label)
    await expect(city).toBeFocused()
    await expect(page.getByRole('listbox')).toHaveCount(0)
    selectEvidence.push({ label, readyMs: ms, focused: true })
  }
  await city.press('ArrowDown')
  await expect(city).toHaveAttribute('aria-expanded', 'true')
  await city.press('Escape')
  await city.press('ArrowDown')
  await expect(city).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('listbox')).toHaveCount(1)
  await city.press('Escape')
  await expect(city).toBeFocused()
  await expect(page.getByRole('listbox')).toHaveCount(0)

  const full = form.getByRole('radio', { name: '原图' })
  const draft = form.getByRole('radio', { name: '预览' })
  await full.press('ArrowDown')
  await expect(draft).toBeChecked()
  await expect(draft).toBeFocused()
  await draft.press('ArrowDown')
  await expect(full).toBeChecked()
  await expect(form.getByRole('radio', { name: '不可用' })).toBeDisabled()
  const watermark = form.getByRole('checkbox', { name: '水印' })
  await watermark.press('Space')
  await expect(watermark).toBeChecked()

  const save = form.getByRole('button', { name: '保存备注' })
  await notes.fill('')
  await expect(notes).toHaveAttribute('aria-invalid', 'true')
  await expect(form.getByText('请填写备注')).toBeVisible()
  await expect(save).toBeDisabled()
  await notes.fill('沿岸校样')
  await expect(form.getByText('请填写备注')).toHaveCount(0)
  await press(save)
  await expect(form.locator('.eu-notice__description')).toHaveText('沿岸校样')

  const progress = form.getByRole('progressbar', { name: '导出进度' })
  const setProgress = value => press(form.getByRole('button', { name: value + '%' }))
  const sampler = await progress.evaluateHandle(node => {
    const fill = node.querySelector('.progress-bar__fill')
    const track = node.querySelector('.progress-bar__track')
    const frames = []
    let raf = 0
    function frame(t) {
      frames.push({ t, target: Number(node.getAttribute('aria-valuenow')) / 100,
        value: Math.round(fill.getBoundingClientRect().width / track.getBoundingClientRect().width * 1000) / 1000 })
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return { frames, stop: () => cancelAnimationFrame(raf) }
  })
  const ratio = () => progress.evaluate(n => n.querySelector('.progress-bar__fill').getBoundingClientRect().width /
    n.querySelector('.progress-bar__track').getBoundingClientRect().width)
  let progressFrames
  try {
    await setProgress(75)
    await expect(progress).toHaveAttribute('aria-valuenow', '75')
    await expect.poll(ratio, { intervals: [16] }).toBeGreaterThan(.505)
    await setProgress(25)
    await expect(progress).toHaveAttribute('aria-valuenow', '25')
    await expect.poll(ratio).toBeCloseTo(.25, 2)
    progressFrames = await sampler.evaluate(s => s.frames)
  } finally {
    await sampler.evaluate(s => s.stop())
    await sampler.dispose()
  }
  if (settings.reduced || settings.manual) {
    for (let i = 1; i < progressFrames.length; i++) {
      const frame = progressFrames[i]
      if (frame.target === progressFrames[i - 1].target) assert(Math.abs(frame.target - frame.value) < .012,
        'Progress must settle immediately with reduced motion')
    }
  }
  await expect(progress.locator('.progress-bar__output')).toHaveText('25%')
  const skeleton = form.locator('.skeleton')
  await expect(skeleton).toBeVisible()
  const skeletonEffects = await skeleton.evaluate(effects)
  if (settings.reduced || settings.manual) assert(!skeletonEffects.some(a => a.loop), 'Reduced skeleton still loops')
  const chip = form.locator('.chip').filter({ hasText: '校样' })
  await expect(chip).toBeVisible()
  const staticChip = await chip.evaluate(effects)
  assert.equal(staticChip.length, 0)
  await expect(form.locator('[data-theme-probe]')).toContainText('主题浮层宿主')
  report.controls.push({ setting: settings.id, selectEvidence, keyboardReopened: true,
    radioSkippedDisabled: true, checkboxSelected: true, requiredAndSave: true, progress: await ratio(), progressFrames,
    skeletonEffects, staticChip, themeProbe: await form.locator('[data-theme-probe]').innerText() })
}

async function checkListStates(page, settings) {
  await page.goto(reviewUrl('list', settings))
  const state = page.getByRole('combobox', { name: '测试列表状态' })
  const results = page.locator('.eu-data-results')
  await state.selectOption('loading')
  await expect(results).toHaveAttribute('aria-busy', 'true')
  await expect(page.getByRole('status', { name: '' }).filter({ hasText: '正在加载' }).first()).toBeVisible()
  await state.selectOption('empty')
  await expect(results.locator('.eu-empty-state__title')).toBeVisible()
  await expect(results.locator('.eu-empty-state__description')).toBeVisible()
  const emptyText = await results.locator('.eu-empty-state__title').innerText()
  await state.selectOption('error')
  await expect(results.getByRole('alert')).toContainText('暂时无法读取归档')
  await results.getByRole('button', { name: '重试' }).click()
  await expect(results.getByRole('button', { name: '小巴哈马浅滩' })).toBeVisible()
  await expect(results).toHaveAttribute('aria-busy', 'false')
  const search = page.getByRole('searchbox', { name: '搜索影像资料' })
  await search.fill('没有对应标题')
  await expect(results.locator('.eu-empty-state__title')).toHaveText('没有匹配结果')
  await results.getByRole('button', { name: '清除筛选' }).click()
  await expect(search).toHaveValue('')
  await expect(results.getByRole('button', { name: '小巴哈马浅滩' })).toBeVisible()
  report.listStates.push({ setting: settings.id, emptyText, retryRestored: true, clearRestored: true })
}

async function checkEntries(page, settings) {
  for (const lib of ['default', 'glass']) {
    const gallery = new URL(root)
    gallery.searchParams.set('mode', settings.mode)
    if (settings.manual) gallery.searchParams.set('motion', 'reduced')
    gallery.hash = lib
    await page.goto(gallery.href)
    const cards = page.locator('[data-component]')
    await expect(cards).toHaveCount(lib === 'default' ? 12 : 10)
    const ids = await cards.evaluateAll(nodes => nodes.map(n => n.dataset.component))
    const entry = { setting: settings.id, lib, ids }
    if (lib === 'default') {
      const card = page.locator('[data-component="buttons"]')
      await card.getByRole('button', { name: '试试点击' }).click()
      await expect(card.getByRole('button', { name: '处理中' })).toBeDisabled()
      const spinner = card.locator('.spinner')
      await expect(spinner).toBeVisible()
      entry.spinner = await spinner.evaluate(effects)
      if (settings.reduced || settings.manual) assert(!entry.spinner.some(a => a.loop), 'Reduced spinner still loops')
      await expect(card.getByRole('status')).toHaveText('操作完成')
      await expect(spinner).toHaveCount(0)
      entry.completed = true
    }
    await expect(page.getByRole('textbox', { name: '文档标题' })).toBeVisible()
    await page.getByRole('link', { name: '交互样板' }).click()
    await expect(page.getByRole('textbox', { name: '封面标题' })).toBeVisible()
    entry.sample = new URL(page.url()).search + new URL(page.url()).hash
    report.entries.push(entry)
  }
}

const profiles = [
  { id: 'desktop', width: 1216, height: 810, mode: 'light' },
  { id: 'narrow-system', width: 320, height: 700, mode: 'dark', reduced: true, touch: true },
  { id: 'manual', width: 640, height: 340, mode: 'dark', manual: true },
]
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
try {
  report.browser = browser.version()
  for (const settings of profiles) {
    const context = await browser.newContext({ viewport: { width: settings.width, height: settings.height },
      reducedMotion: settings.reduced ? 'reduce' : 'no-preference', colorScheme: settings.mode, hasTouch: Boolean(settings.touch) })
    try {
      const page = await context.newPage()
      page.setDefaultTimeout(6500)
      page.on('pageerror', e => report.errors.push(e.message))
      if (!Object.keys(report.build).length) {
        for (const file of ['index.html', 'review/index.html']) {
          const res = await page.goto(new URL(file, root).href)
          assert.equal(res.status(), 200)
          report.build[file] = sha256(await res.body())
          if (source) assert.equal(report.build[file], sha256(readFileSync(join(source, 'out', file))), 'Unexpected build for ' + file)
        }
      }
      if (!settings.manual) await inspectRoutes(page, settings)
      await checkControls(page, settings)
      await checkListStates(page, settings)
      await checkEntries(page, settings)
      console.log(settings.id, 'complete')
    } finally {
      await context.close()
    }
  }
  assert.deepEqual(report.errors, [])
} catch (error) {
  report.errors.push(String(error))
  throw error
} finally {
  writeFileSync(join(evidence, 'coverage.json'), JSON.stringify(report, null, 2) + '\n')
  console.log(report.visits.length, 'fixture visits,', report.controls.length, 'control profiles,', report.entries.length, 'gallery/sample journeys')
  await browser.close()
}
