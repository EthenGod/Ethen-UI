import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

async function sampleIcon(control, action) {
  const svg = control.locator('[data-eu-icon-action]')
  await expect(svg).toHaveAttribute('aria-hidden', 'true')
  const take = () => svg.evaluate(icon => {
    const box = icon.getBoundingClientRect()
    const button = icon.closest('a,button').getBoundingClientRect()
    return { size: [box.width, box.height], stroke: getComputedStyle(icon).strokeWidth,
      button: [button.x, button.y, button.width, button.height],
      curve: getComputedStyle(icon.firstElementChild).transitionTimingFunction,
      parts: Array.from(icon.children, part => {
        const style = getComputedStyle(part)
        return [style.translate, style.scale, style.rotate]
      }) }
  })
  await control.scrollIntoViewIfNeeded()
  const dialog = control.locator('xpath=ancestor::*[@role="dialog" or self::dialog][1]')
  if (await dialog.count()) {
    // Presence animations can still be scaling the guide after it becomes visible.
    await expect.poll(() => svg.evaluate(el =>
      Math.abs(el.getBoundingClientRect().width - parseFloat(getComputedStyle(el).width)))).toBeLessThan(.03)
  }
  const before = await take()
  // Record an actual CSS transition started by hover/focus. A fixed test-only
  // duration lets slower renderers capture the same halfway geometry.
  await svg.evaluate(el => {
    for (const part of el.children) part.style.transitionDuration = '1200ms'
    el.addEventListener('transitionstart', () => {
      el.engagedAnimations = el.getAnimations({ subtree: true })
      for (const animation of el.engagedAnimations) { animation.pause(); animation.currentTime = 600 }
    }, { once: true })
  })
  await action()
  await expect.poll(() => svg.evaluate(el => el.engagedAnimations?.length || 0)).toBeGreaterThan(0)
  const middle = await take()
  await svg.evaluate(el => { for (const anim of el.engagedAnimations) anim.finish() })
  const after = await take()
  assert(!middle.curve.split(/, (?=[a-z])/).includes('linear'), 'An action glyph should ease into its feedback')
  assert.notDeepEqual(before.parts, middle.parts)
  assert.notDeepEqual(middle.parts, after.parts)
  after.size.forEach((n, i) => assert(Math.abs(n - before.size[i]) < .05))
  assert.deepEqual(after.stroke, before.stroke)
  after.button.forEach((n, i) => assert(Math.abs(n - before.button[i]) < 1, 'The action target shifted during the glyph motion'))
  return { before, middle, after }
}


async function checkSuccessStroke(page, skin, reduced = false) {
  // Exercise the real button state, not a detached SVG fixture.
  await page.getByRole('button', { name: skin === 'glass' ? '添加到项目' : '试试点击', exact: true }).click()
  const done = page.getByRole('button', { name: skin === 'glass' ? '已添加' : '完成，再试一次', exact: true })
  const icon = done.locator('.eu-show-icon-success')
  await expect(icon).toHaveAttribute('aria-hidden', 'true')
  const result = await icon.locator('path').evaluate(path => {
    const total = path.getTotalLength()
    const vertices = [0, Math.hypot(5, 5), total].map(distance => {
      const {x, y} = path.getPointAtLength(distance)
      return [Math.round(x), Math.round(y)]
    })
    const stroke = path.getAnimations().find(animation => animation.animationName === 'eu-show-icon-confirm')
    if (!stroke) return {vertices, offsets: [], dash: getComputedStyle(path).strokeDasharray}
    const duration = stroke.effect.getTiming().duration
    stroke.pause()
    const offsets = [0, .25, .5, .75, 1].map(portion => {
      stroke.currentTime = portion * duration
      return Number.parseFloat(getComputedStyle(path).strokeDashoffset)
    })
    stroke.finish()
    return {vertices, offsets, curve: getComputedStyle(path).animationTimingFunction}
  })
  assert.deepEqual(result.vertices, [[4, 12], [9, 17], [20, 6]], 'The short downstroke should be drawn before the long upstroke')
  if (reduced) {
    assert.deepEqual(result.offsets, [])
    assert.equal(result.dash, 'none')
  } else {
    assert.equal(result.offsets.length, 5, 'Completion should play one real stroke animation')
    assert.equal(result.offsets[0], 1)
    assert.equal(result.offsets[4], 0)
    assert(result.offsets.slice(1).every((value, i) => value < result.offsets[i]))
    assert(Math.abs(result.offsets[2] - .5) > .05, 'The confirmation stroke should not run at a constant speed')
  }
  return result
}

export async function checkSemanticIconMotion(browser, base) {
  const rows = []
  for (const [skin, mode] of [['default', 'light'], ['glass', 'dark']]) {
    const p = await browser.newPage({ viewport: {width:1226,height:1200}, reducedMotion:'no-preference' })
    try {
      await p.goto(base + '?mode=' + mode + '#' + skin)
      const confirmation = await checkSuccessStroke(p, skin)
      const search = p.getByRole('button', {name:'全局搜索',exact:true})
      const searchMotion = await sampleIcon(search, () => search.hover())
      await p.mouse.move(0, 0)
      const reveal = p.getByRole('button', { name: '版面设置', exact: true })
      const revealed = await sampleIcon(reveal, () => reveal.hover())
      assert.deepEqual(revealed.before.parts[0], revealed.after.parts[0], 'The drawer frame must remain anchored')
      await p.mouse.move(0, 0)
      const reset = p.getByRole('button', { name: skin === 'glass' ? '重置' : '重置收藏', exact: true })
      const resetting = await sampleIcon(reset, () => reset.hover())
      await p.mouse.move(0, 0)
      const expand = p.getByRole('button', {name:/^放大.+预览$/}).first()
      await expand.focus()
      await p.keyboard.press('Shift+Tab')
      const expanded = await sampleIcon(expand, async () => {
        await p.keyboard.press('Tab')
        await expect(expand).toBeFocused()
      })
      await p.getByRole('button',{name:'接入项目',exact:true}).click()
      const guide = p.getByRole('dialog')
      const download = guide.getByRole('link',{name:/下载组件库/})
      const downloading = await sampleIcon(download, () => download.hover())
      assert.deepEqual(downloading.before.parts[1], downloading.after.parts[1], 'Download tray must remain anchored')
      const copy = guide.getByRole('button', { name: '复制代码', exact: true })
      await copy.focus()
      await p.keyboard.press('Shift+Tab')
      const copying = await sampleIcon(copy, async () => {
        await p.keyboard.press('Tab')
        await expect(copy).toBeFocused()
      })
      rows.push({skin,mode,confirmation,search:searchMotion,expand:expanded,download:downloading,reveal:revealed,reset:resetting,copy:copying})
    } finally { await p.close() }
  }
  for (const preference of ['system', 'app', 'touch']) {
    const page = await browser.newPage({viewport:{width:390,height:740}, hasTouch:preference==='touch',
      isMobile:preference==='touch', reducedMotion:preference==='system'?'reduce':'no-preference'})
    try {
      await page.goto(base + '?mode=light' + (preference==='app'?'&motion=reduced':'') + '#glass')
      if (preference !== 'touch') await checkSuccessStroke(page, 'glass', true)
      const search = page.getByRole('button',{name:'全局搜索',exact:true})
      if (preference==='touch') {
        await search.tap()
        await expect(page.getByRole('dialog',{name:'全局搜索'})).toBeVisible()
        await page.touchscreen.tap(5, 5)
        await expect(page.getByRole('dialog',{name:'全局搜索'})).not.toBeVisible()
      } else await search.hover()
      const engaged = locator => locator.locator('[data-eu-icon-action]').evaluate(el =>
        getComputedStyle(el).getPropertyValue('--eu-icon-engaged').trim())
      assert.equal(await engaged(search), '', preference)
      const reset = page.getByRole('button', { name: '重置', exact: true })
      if (preference === 'touch') {
        await reset.tap()
        // Chromium can keep :active through click and into a later paint.
        // Its press feedback is intentional. Check for a stuck state at release.
        await expect.poll(() => reset.evaluate(el => el.matches(':active'))).toBe(false)
      } else await reset.hover()
      assert.equal(await engaged(reset), '', preference)
      if (preference === 'touch') {
        const paths = reset.locator('[data-eu-icon-action="reset"] > path')
        await expect.poll(() => paths.evaluateAll(nodes => nodes.map(el => getComputedStyle(el).rotate)))
          .toEqual(['0deg', '0deg'])
      }
      const reveal = page.getByRole('button', { name: '版面设置', exact: true })
      if (preference === 'touch') {
        await reveal.tap()
        await expect(page.getByRole('dialog', { name: '版面设置' })).toBeVisible()
        await page.keyboard.press('Escape')
      } else await reveal.hover()
      if (preference !== 'touch') assert.equal(await engaged(reveal), '', preference)
      const guide = page.getByRole('button', { name: '接入项目', exact: true })
      if (preference === 'touch') await guide.tap()
      else await guide.click()
      const copy = page.getByRole('dialog').getByRole('button', { name: '复制代码' })
      await expect(copy).toBeVisible()
      if (preference !== 'touch') await copy.hover()
      assert.equal(await engaged(copy), '', preference)
    } finally { await page.close() }
  }
  return rows
}
