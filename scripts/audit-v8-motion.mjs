import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'

const [base = 'http://127.0.0.1:4184/', output = 'artifacts/v8-review/motion'] = process.argv.slice(2)
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const report = { browser: browser.version(), passed: false, cases: [] }

// Relative positions distinguish moving controls from the browser scrolling a focused field into view.
function positions(controls) {
  return controls.evaluateAll(nodes => nodes.map(node => {
    const surface = node.closest('[data-component], [role="dialog"]').getBoundingClientRect()
    const box = node.getBoundingClientRect()
    return [box.x - surface.x, box.y - surface.y, box.width, box.height]
  }))
}

// Pause the actual fill transition midway, then reverse from that frame.
async function sampleFavorite(icon, trigger) {
  const trace = await icon.evaluateHandle(svg => {
    // A CSS colour may serialize as rgb(), rgba() or another supported space.
    const ink = document.createElement('canvas').getContext('2d')
    function alpha() {
      ink.clearRect(0, 0, 1, 1)
      ink.fillStyle = getComputedStyle(svg).fill
      ink.fillRect(0, 0, 1, 1)
      return ink.getImageData(0, 0, 1, 1).data[3]
    }
    const before = alpha()
    const finished = new Promise((resolve, reject) => {
      const observer = new MutationObserver(() => {
        clearTimeout(deadline)
        observer.disconnect()
        const start = alpha()
        const transition = svg.getAnimations().find(item => item.transitionProperty === 'fill')
        const ms = transition?.effect.getTiming().duration ?? 0
        if (transition) { transition.pause(); transition.currentTime = ms / 2 }
        resolve({ before, start, middle: alpha(), ms })
      })
      const deadline = setTimeout(() => {
        observer.disconnect()
        reject(new Error('Favorite fill did not update'))
      }, 5000)
      observer.observe(svg, { attributes: true, attributeFilter: ['fill'] })
    })
    return { finished }
  })
  try {
    await trigger.press('Space')
    return await trace.evaluate(state => state.finished)
  } finally { await trace.dispose() }
}

async function checkFavorite(favorite, reset, reduced) {
  const icon = favorite.locator('.lucide-heart')
  const select = await sampleFavorite(icon, favorite)
  await expect(favorite).toHaveAttribute('aria-pressed', 'true')
  const clear = await sampleFavorite(icon, reset)
  await expect(favorite).toHaveAttribute('aria-pressed', 'false')
  if (reduced) {
    assert.equal(select.ms, 0)
    assert.equal(clear.ms, 0)
    assert.equal(select.start, 255)
    assert.equal(clear.start, 0)
  } else {
    assert.equal(select.ms, 150)
    assert(select.middle > 0 && select.middle < 255)
    assert(Math.abs(clear.start - select.middle) <= 2, 'Favourite reset jumped before reversing')
    assert(clear.middle < clear.start && clear.middle > 0)
    await icon.evaluate(el => el.getAnimations().forEach(animation => animation.finish()))
  }
  return { select, clear }
}

async function check(page, library, profile) {
  const record = { library, profile, states: [] }
  report.cases.push(record)
  function compare(label, before, after) {
    record.states.push({ label, before, after })
    assert.equal(before.length, after.length, label)
    assert(before.length > 0, label)
    for (const [i, box] of before.entries()) {
      assert(box.every((value, axis) => Math.abs(value - after[i][axis]) <= 1),
        library + ' ' + profile.width + ' ' + label + ' moved: ' + JSON.stringify({ before, after }))
    }
  }

  await page.goto(new URL('?' + (profile.fontSize ? 'motion=reduced' : 'mode=dark') + '#' + library, base).href)
  if (profile.fontSize) await page.addStyleTag({ content: 'html { font-size: ' + profile.fontSize + 'px; }' })
  const glass = library === 'glass'
  const card = id => page.locator('[data-component="' + (glass ? 'glass-' : '') + id + '"]')
  const inputs = card('fields').locator('input')
  const name = inputs.first()
  await name.focus()
  await page.evaluate(() => document.fonts.ready)
  const valid = await positions(inputs)
  await name.fill('')
  await expect(name).toHaveAttribute('aria-invalid', 'true')
  await expect(card('fields').getByText('请输入项目名称')).toBeVisible()
  compare('validation shown', valid, await positions(inputs))
  await name.fill('Ethen Studio')
  await expect(card('fields').getByText('请输入项目名称')).toHaveCount(0)
  compare('validation cleared', valid, await positions(inputs))

  const buttons = card('buttons')
  const row = buttons.locator(glass ? '.eu-lg-button-stack > div > button' : '.eu-show-button-line > button')
  const action = buttons.getByRole('button', { name: glass ? '保存更改' : '试试点击', exact: true })
  await action.focus()
  const idle = await positions(row)
  await action.press('Space')
  if (!glass) {
    await expect(buttons.getByRole('button', { name: '处理中' })).toBeVisible()
    compare('pending', idle, await positions(row))
  }
  await expect(buttons.getByRole('button', { name: glass ? '已保存' : '完成，再试一次' })).toBeVisible()
  compare('completed', idle, await positions(row))
  if (glass) {
    await buttons.getByRole('button', { name: '重置', exact: true }).press('Space')
    compare('reset', idle, await positions(row))
  }

  const reduced = Boolean(profile.fontSize || profile.reduce)
  const favorite = buttons.getByRole('button', { name: glass ? '收藏玻璃样式' : /^(已)?收藏$/, exact: true })
  const reset = buttons.getByRole('button', { name: glass ? '重置' : '重置收藏', exact: true })
  record.favorite = await checkFavorite(favorite, reset, reduced)
  if (glass) {
    const studioFavorite = card('surface').getByRole('button', { name: '收藏 Ethen Studio', exact: true })
    record.studioFavorite = await checkFavorite(studioFavorite, studioFavorite, reduced)
  }

  await buttons.locator('header button').press('Space')
  const dialog = page.getByRole('dialog')
  const copy = dialog.locator('.eu-suite-copy button')
  // Width and height are independent of the dialog's entrance transform.
  const size = () => copy.evaluate(el => [[el.offsetWidth, el.offsetHeight]])
  const ready = await size()
  await copy.press('Space')
  await expect(copy).toHaveAccessibleName('已复制')
  compare('copy success', ready, await size())
  await expect(copy).toHaveAccessibleName('复制代码')
  compare('copy feedback cleared', ready, await size())
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
}

try {
  for (const profile of [{ width: 1027, height: 1180 }, { width: 320, height: 700 }, { width: 320, height: 440, fontSize: 20 }, { width: 640, height: 340, reduce: true }]) {
    for (const library of ['default', 'glass']) {
      const page = await browser.newPage({ viewport: { width: profile.width, height: profile.height },
        locale: 'zh-CN', reducedMotion: profile.reduce ? 'reduce' : 'no-preference' })
      // Keep the machine's clipboard untouched.
      await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
        configurable: true, value: { writeText: () => Promise.resolve() },
      }))
      try { await check(page, library, profile) }
      finally { await page.close() }
    }
  }
  report.passed = true
  console.log(report.cases.length, 'gallery feedback layout profiles passed')
} finally {
  mkdirSync(output, { recursive: true })
  writeFileSync(join(output, 'feedback-layout.json'), JSON.stringify(report, null, 2) + '\n')
  await browser.close()
}
