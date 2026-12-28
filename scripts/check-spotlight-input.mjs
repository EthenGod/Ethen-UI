import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

async function geometry(dialog) {
  return dialog.evaluate(node => {
    const bar = node.querySelector('.eu-spot-bar'), input = bar.querySelector('textarea')
    const viewport = node.querySelector('.eu-spot-scroll .eu-scroll-viewport')
    const list = node.querySelector('[role="listbox"]'), panel = node.querySelector('.eu-spot-panel')
    const last = list.lastElementChild
    return {
      bar: bar.getBoundingClientRect().height, radius: parseFloat(getComputedStyle(bar).borderTopLeftRadius),
      textHeight: input.clientHeight, contentHeight: input.scrollHeight,
      line: parseFloat(getComputedStyle(input).lineHeight),
      multiline: node.hasAttribute('data-multiline'), viewportRadius: parseFloat(getComputedStyle(viewport).borderTopLeftRadius),
      innerGap: panel.getBoundingClientRect().bottom - viewport.getBoundingClientRect().bottom,
      lastGap: last && panel.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom,
    }
  })
}

// Run both directions on the browser's live timeline. Firefox retargets a CSS
// transition against its clock even if a test manually seeks a paused effect.
async function reverseWrap(dialog) {
  const bar = dialog.locator('.eu-spot-bar')
  try {
    return await bar.evaluate(el => new Promise((resolve, reject) => {
      const field = el.querySelector('textarea')
      const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
      function edit(text) {
        setValue.call(field, text)
        field.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }))
      }
      // Observe the live transition from the same browser task that starts it.
      // A driver round trip after the edit can miss its middle on a busy renderer.
      el.style.transitionDuration = '1000ms'
      el.getBoundingClientRect()
      const start = performance.now()
      let expanding
      function step() {
        if (performance.now() - start > 3500) return reject(new Error('No intermediate wrap or reversal frame'))
        const tween = el.getAnimations().find(a => a.transitionProperty === 'height')
        if (tween) {
          const keys = tween.effect.getKeyframes()
          const frame = { from: parseFloat(keys[0].height), to: parseFloat(keys.at(-1).height), now: el.getBoundingClientRect().height }
          if (!expanding && frame.now > (frame.from + frame.to) / 2 && frame.now < frame.to - 1) {
            expanding = frame
            edit('文字')
          } else if (expanding && frame.to < frame.now && frame.now < frame.from) {
            return resolve({ expanding, contracting: frame })
          }
        }
        requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
      edit('自然换行的搜索文字'.repeat(8))
    }))
  } finally { await bar.evaluate(el => { el.style.removeProperty('transition-duration') }) }
}

export async function checkSpotlightInput(browser, base) {
  const evidence = []
  for (const skin of ['default', 'glass']) {
    const url = new URL(base)
    url.hash = skin
    url.searchParams.set('mode', 'dark')
    const page = await browser.newPage({ viewport: { width: 1226, height: 1180 } })
    try {
      await page.goto(url.href)
      const trigger = page.getByRole('button', { name: '全局搜索', exact: true })
      await trigger.click()
      const dialog = page.locator('.eu-spot-dialog'), input = dialog.getByRole('textbox', { name: '全局搜索', exact: true })
      await expect(dialog).toHaveAttribute('data-presence', 'open')
      await expect(input).toBeFocused()
      await expect(dialog.locator('.eu-spot-bar kbd')).toHaveCount(0)
      await input.press('ArrowUp')
      const last = dialog.getByRole('option').last()
      await expect(last).toHaveAttribute('aria-selected', 'true')
      const single = await geometry(dialog)
      assert(single.bar < 74 && Math.abs(single.radius - single.bar / 2) < 1)
      assert(single.viewportRadius >= 8 && single.innerGap >= 10 && Math.abs(single.lastGap - single.innerGap) <= 1)
      assert.equal(single.textHeight, single.contentHeight)
      const shapes = await dialog.locator('.eu-spot-item-icon > svg').evaluateAll(nodes => nodes.map(svg => ({
        artwork: svg.innerHTML, genericSearch: svg.classList.contains('eu-icon-search'),
      })))
      const distinctIcons = new Set(shapes.map(icon => icon.artwork)).size
      assert.equal(shapes.length, await dialog.getByRole('option').count())
      assert(shapes.every(icon => !icon.genericSearch) && distinctIcons > 1)

      const { expanding, contracting } = await reverseWrap(dialog)
      assert(contracting.from >= expanding.now - 1 && contracting.from < expanding.to - 1 &&
        contracting.to === expanding.from, JSON.stringify({ expanding, contracting }))
      await expect(dialog).not.toHaveAttribute('data-multiline', '')
      await dialog.locator('.eu-spot-bar').evaluate(el => el.getAnimations().forEach(a => a.finish()))

      const text = '同一条窄屏会换行的搜索文字'.repeat(2)
      await input.fill(text)
      await expect(dialog).not.toHaveAttribute('data-multiline', '')
      await page.setViewportSize({ width: 320, height: 460 })
      await expect(dialog).toHaveAttribute('data-multiline', '')
      await expect.poll(() => geometry(dialog).then(g => g.bar > 56 && g.radius === 18 && g.textHeight === g.contentHeight)).toBe(true)
      const wrapped = await geometry(dialog)
      await expect(input).toHaveValue(text)
      await page.setViewportSize({ width: 1226, height: 1180 })
      await expect(dialog).not.toHaveAttribute('data-multiline', '')
      await input.fill('字')
      await input.press('Shift+Enter')
      await expect(input).toHaveValue('字\n')
      await expect(dialog).toHaveAttribute('data-multiline', '')
      await input.fill('')
      await expect(dialog).not.toHaveAttribute('data-multiline', '')
      for (const query of ['排序 表格', '批量选择', 'TABLE　sort']) {
        await input.fill(query)
        await expect(dialog.getByRole('option')).toHaveCount(1)
        await expect(dialog.getByRole('option')).toContainText('数据表格')
      }
      await input.fill('')
      await input.press('Escape')
      await expect(dialog).not.toBeVisible()
      await expect(trigger).toBeFocused()
      evidence.push({ skin, single, expanding, contracting, wrapped, distinctIcons })
    } finally { await page.close() }

    // A docked keyboard may shrink only visualViewport. Keep the layout
    // viewport unchanged so the test would catch positioning against innerHeight.
    for (const width of [320, 1226]) {
      const touch = await browser.newPage({ viewport: { width, height: 640 }, hasTouch: true, reducedMotion: 'reduce' })
      try {
        url.searchParams.set('mode', 'light')
        await touch.goto(url.href)
        const trigger = touch.getByRole('button', { name: '全局搜索', exact: true })
        const dialog = touch.locator('.eu-spot-dialog')
        const field = dialog.getByRole('textbox', { name: '全局搜索', exact: true })
        for (const text of ['', '不能命中的长搜索'.repeat(12)]) {
          await trigger.tap()
          await expect(field).toBeFocused()
          await expect(dialog.getByRole('button', { name: '关闭搜索', includeHidden: true })).toHaveCount(0)
          await touch.evaluate(() => {
            Object.defineProperties(visualViewport, {
              height: { configurable: true, value: 240 },
              offsetTop: { configurable: true, value: 28 },
            })
            visualViewport.dispatchEvent(new Event('resize'))
          })
          await field.fill(text)
          if (!text) {
            const gap = await geometry(dialog)
            // All of the reclaimed space belongs to the list. Only the
            // panel's existing padding/border should remain below it.
            assert(gap.innerGap >= 8 && gap.innerGap <= 13, JSON.stringify(gap))
          } else {
            await expect(dialog.locator('.eu-spot-empty')).toBeVisible()
          }
          const target = await dialog.evaluate(node => {
            const view = visualViewport, bottom = view.offsetTop + view.height
            const x = Math.round(view.width / 2), y = Math.floor(bottom - 12)
            return { x, y, room: bottom - node.getBoundingClientRect().bottom,
              backdrop: document.elementFromPoint(x, y) === node }
          })
          assert(target.room >= 24 && target.backdrop, JSON.stringify({ skin, width, text, target }))
          assert.equal(await dialog.locator('.eu-spot-bar').evaluate(el => el.getAnimations().length), 0)
          await touch.touchscreen.tap(target.x, target.y)
          await expect(dialog).not.toBeVisible()
          await expect(trigger).toBeFocused()
        }
      } finally { await touch.close() }
    }
  }
  return evidence
}
