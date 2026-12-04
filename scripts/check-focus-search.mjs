import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

// Pause the animation created by a real query edit. Check the rendered surface
// and its optical receiver, not only the keyframes of a transparent wrapper.
async function pauseNextHeight(panel) {
  await panel.evaluate(node => {
    new MutationObserver((_, observer) => {
      const tween = node.getAnimations().find(animation => animation.effect.getKeyframes()[0].height)
      if (!tween) return
      observer.disconnect()
      tween.pause()
      tween.currentTime = 72
    }).observe(node, { subtree: true, childList: true, characterData: true })
  })
}
async function heightFrame(panel) {
  await expect.poll(() => panel.evaluate(node => node.getAnimations().some(animation => animation.playState === 'paused'))).toBe(true)
  return panel.evaluate(node => {
    const animation = node.getAnimations().find(tween => tween.playState === 'paused')
    const keys = animation.effect.getKeyframes()
    const surface = node.querySelector('.eu-spot-panel'), lens = surface.querySelector('[data-eu-glass-layer]')
    return { from: parseFloat(keys[0].height), to: parseFloat(keys.at(-1).height), height: node.getBoundingClientRect().height,
      surface: surface.getBoundingClientRect().height, lens: lens?.getBoundingClientRect().height }
  })
}

// Top-layer pickers do not expose a scrollbar element or their own scrollTop.
// Watch an actual option move relative to the trigger under a stationary mouse.
async function pickerThreshold(page) {
  const picker = page.getByRole('combobox', { name: '正文字号' })
  if (!await picker.evaluate(el => getComputedStyle(el).appearance === 'base-select')) return
  await picker.evaluate(el => {
    for (let i = 0; i < 44; i++) el.add(new Option('字号 ' + i, String(i)))
    el.scrollIntoView({ block: 'center', behavior: 'instant' })
  })
  await picker.click()
  const row = await picker.evaluate(el => [...el.options].map(o => o.getBoundingClientRect()).find(r => r.top > 8 && r.bottom < innerHeight).toJSON())
  await page.mouse.move(row.x + 20, row.y + 10)
  const active = () => picker.evaluate(el => el.parentElement.hasAttribute('data-scroll-active'))
  await expect.poll(active).toBe(false)
  const offset = () => picker.evaluate(el => el.options[0].getBoundingClientRect().y - el.getBoundingClientRect().y)
  const start = await offset()
  await page.mouse.wheel(0, 17)
  await expect.poll(offset).toBe(start - 17)
  assert.equal(await active(), false)
  await page.mouse.wheel(0, 1)
  await expect.poll(offset).toBe(start - 18)
  await expect.poll(active).toBe(true)
  await page.keyboard.press('Escape')
  await expect(picker).toBeFocused()
  return { quiet: 17, shown: 18 }
}

export async function checkFocusSearch(browser, base) {
  const evidence = []
  for (const skin of ['default', 'glass']) for (const narrow of [false, true]) {
    const width = narrow ? 320 : 1226, height = narrow ? 520 : 1180
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: narrow, reducedMotion: narrow ? 'reduce' : 'no-preference' })
    try {
      const url = new URL(base)
      url.hash = skin
      url.searchParams.set('mode', narrow ? 'light' : 'dark')
      await page.goto(url.href)
      const field = page.getByRole('combobox', { name: '搜索组件', exact: true })
      await field.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await field.fill('输入')
      await expect(page.getByRole('listbox', { name: '组件搜索建议' })).toBeVisible()
      const veil = page.locator('.eu-focus-veil')
      await expect(veil).toHaveCSS('opacity', '1')
      const inline = await veil.evaluate(el => {
        const bounds = el.getBoundingClientRect(), mask = el.querySelector('mask')
        const [opening, results] = mask.querySelectorAll('g > rect')
        // Geometry in SVG defs is expressed in the fixed veil's user space.
        const rect = new DOMRect(bounds.x + opening.x.baseVal.value, bounds.y + opening.y.baseVal.value,
          opening.width.baseVal.value, opening.height.baseVal.value)
        const field = document.querySelector('.eu-suite-search-wrap').getBoundingClientRect()
        const popup = document.querySelector('.eu-suite-search-layer').getBoundingClientRect()
        return { pointer: getComputedStyle(el).pointerEvents, mode: el.dataset.mode, mask: getComputedStyle(mask).maskType,
          blur: el.querySelector('feGaussianBlur').getAttribute('stdDeviation'), radius: opening.getAttribute('rx'),
          clearsBoth: rect.left < Math.min(field.left, popup.left) && rect.right > Math.max(field.right, popup.right) &&
            rect.top < Math.min(field.top, popup.top) && rect.bottom > Math.max(field.bottom, popup.bottom),
          results: Number(results.getAttribute('width')), width: bounds.width }
      })
      assert.equal(inline.pointer, 'none')
      assert.equal(inline.mask, 'luminance')
      assert.equal(inline.blur, '28')
      assert.equal(inline.radius, '36')
      assert.equal(inline.mode, narrow ? 'light' : 'dark')
      assert(inline.clearsBoth, JSON.stringify(inline))
      assert(inline.results > 0, 'Filtered cards share the opening')
      await field.press('Escape')
      await expect(veil).toHaveCount(0)
      await expect(field).toHaveValue('输入')

      const picker = skin === 'glass' && !narrow ? await pickerThreshold(page) : undefined
      await page.getByRole('link', { name: '全局搜索' }).click()
      const trigger = page.getByRole('button', { name: '全局搜索', exact: true })
      await trigger.focus()
      await page.keyboard.press(narrow ? '/' : 'Control+k')
      const dialog = page.getByRole('dialog', { name: '全局搜索' })
      const input = dialog.getByRole('combobox'), options = dialog.getByRole('option')
      const panel = dialog.locator('.eu-spot-results')
      await expect(input).toBeFocused()
      await expect(options).toHaveCount(skin === 'default' ? 12 : 10)
      await expect(dialog).toHaveAttribute('data-presence', 'open')
      const geometry = await dialog.evaluate(node => {
        const [bar, panel] = ['.eu-spot-bar', '.eu-spot-panel'].map(s => node.querySelector(s).getBoundingClientRect())
        const view = window.visualViewport
        return { native: node.matches('dialog:modal'), background: getComputedStyle(node).backgroundColor, left: bar.left, right: bar.right,
          top: bar.top, bottom: panel.bottom, gap: panel.top - bar.bottom, height: view.height, width: view.width,
          material: node.querySelectorAll('[data-eu-glass-layer]').length }
      })
      assert(geometry.native && geometry.gap >= 9 && geometry.left >= 11 && geometry.right <= width - 11, JSON.stringify(geometry))
      assert(geometry.bottom <= height && Math.abs(geometry.top - (narrow ? 16 : height * .12)) < 1, JSON.stringify(geometry))
      assert.equal(geometry.background, 'rgba(0, 0, 0, 0)')
      assert.equal(geometry.material, skin === 'glass' ? 2 : 0)
      if (skin === 'default') await expect(page.locator('.dk-light-overlay')).toHaveCount(0)

      await input.press('ArrowUp')
      await expect(options.last()).toHaveAttribute('aria-selected', 'true')
      await input.press('ArrowDown')
      await expect(options.first()).toHaveAttribute('aria-selected', 'true')
      let reversal
      if (!narrow) {
        await pauseNextHeight(panel)
        await input.fill('输入')
        const shrinking = await heightFrame(panel)
        await pauseNextHeight(panel)
        await input.fill('')
        const growing = await heightFrame(panel)
        for (const frame of [shrinking, growing]) {
          assert(Math.abs(frame.height - frame.surface) < 1 && (frame.lens === undefined || Math.abs(frame.height - frame.lens) < 1), JSON.stringify(frame))
        }
        assert(shrinking.to < shrinking.height && shrinking.height < shrinking.from)
        assert(growing.to > growing.height && growing.height > growing.from)
        assert(Math.abs(growing.from - shrinking.height) < 1, JSON.stringify({ shrinking, growing }))
        await panel.evaluate(node => node.getAnimations().forEach(animation => animation.finish()))
        reversal = { shrinking, growing }
        const cdp = await page.context().newCDPSession(page)
        await input.evaluate(el => el.addEventListener('keydown', event => {
          if (event.key === 'Enter') el.dataset.composingEnter = String(event.isComposing)
        }, { once: true }))
        await cdp.send('Input.imeSetComposition', { text: '输', selectionStart: 1, selectionEnd: 1 })
        await input.press('Enter')
        await expect(input).toHaveAttribute('data-composing-enter', 'true')
        await expect(dialog).toBeVisible()
        await expect(options).toHaveCount(skin === 'default' ? 12 : 10)
        await cdp.send('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 })
        await cdp.detach()
      }
      await input.fill('x404y')
      await expect(dialog.getByText('没有找到相关内容', { exact: true }).first()).toBeVisible()
      await expect(input).not.toHaveAttribute('aria-activedescendant', /.+/)
      if (narrow) assert.equal(await panel.evaluate(node => node.getAnimations().length), 0)
      await dialog.getByRole('button', { name: '清空搜索' }).click()
      await expect(input).toBeFocused()
      await input.fill('输入')
      await expect(options).toHaveCount(1)
      const item = await options.first().locator('strong').innerText()
      if (narrow) await options.first().tap()
      else await input.press('Enter')
      await expect(dialog).toHaveCount(0)
      await expect(page.getByRole('heading', { name: item, exact: true })).toBeVisible()
      await expect(trigger).toBeFocused()

      // A slash typed inside the selected field belongs to the editor.
      const editor = page.locator('.eu-search-example-card input:not([type=hidden])').first()
      await editor.focus()
      await editor.press('/')
      await expect(dialog).toHaveCount(0)
      await trigger.click()
      await input.press('Escape')
      await expect(trigger).toBeFocused()
      await trigger.click()
      await page.mouse.click(2, 2)
      await expect(dialog).toHaveCount(0)
      await expect(trigger).toBeFocused()
      if (narrow) {
        await page.emulateMedia({ forcedColors: 'active' })
        await trigger.click()
        await expect(dialog.locator('.eu-spot-bar')).toHaveCSS('border-top-style', 'solid')
        if (skin === 'glass') await expect(dialog.locator('.eu-search-material').first()).toHaveCSS('display', 'none')
        await input.press('Escape')
      }
      evidence.push({ skin, width, inline, geometry, reversal, picker })
    } finally { await page.close() }
  }
  return evidence
}
