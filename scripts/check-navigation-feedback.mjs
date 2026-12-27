import assert from 'node:assert/strict'
import { checkCompactTargets } from './check-input-capabilities.mjs'
import { expect } from '@playwright/test'

export async function checkNavigationFeedback(browser, baseUrl) {
  for (const skin of ['default', 'glass']) {
    const page = await browser.newPage({ viewport: { width: 1234, height: 1261 } })
    try {
      await page.goto(baseUrl + '?mode=dark#' + skin)
      const head = page.getByRole('button', { name: skin === 'default' ? '查看 Button 最小用法' : '查看 GlassButton 最小用法' })
      await head.focus()
      await page.keyboard.press('Shift+Tab')
      const targets = [head]
      if (skin === 'default') {
        const buttons = page.locator('[data-component="buttons"]')
        for (const name of ['试试点击', '收藏', '描边', '轻量', '重置收藏']) {
          targets.push(buttons.getByRole('button', { name, exact: true }))
        }
      }
      for (const target of targets) {
        await page.keyboard.press('Tab')
        await expect(target).toBeFocused()
        await expect(target).toHaveCSS('outline-style', 'solid')
        await expect(target).toHaveCSS('outline-width', '2px')
        await expect(target).not.toHaveCSS('outline-color', 'rgba(0, 0, 0, 0)')
        assert(!await target.evaluate(el => getComputedStyle(el).boxShadow.includes('rgb(17, 20, 24)')))
      }

      const card = page.locator('[data-component$="navigation"]')
      const nav = card.locator('.eu-pages')
      const button = name => card.getByRole('button', { name, exact: true })
      const current = nav.locator('[aria-current="page"]')
      await card.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      if (skin === 'glass') {
        await expect(nav).toHaveCSS('height', '44px')
        const refraction = () => nav.evaluate(el => {
          const id = el.style.getPropertyValue('--dk-glass-optics').match(/#([\w-]+)/)?.[1]
          return Number(document.getElementById(id)?.querySelector('feDisplacementMap')?.getAttribute('scale'))
        })
        await expect.poll(refraction).toBeGreaterThan(0)
        const idle = await refraction()
        await current.hover()
        await page.mouse.down()
        try {
          await expect(current).toHaveAttribute('data-dk-glass-contact', '')
          await expect.poll(() => current.evaluate(el => parseFloat(getComputedStyle(el).scale))).toBeGreaterThan(1)
          await expect.poll(refraction).toBeGreaterThan(idle)
          await expect(nav).not.toHaveAttribute('data-dk-glass-motion')
        } finally {
          await page.mouse.up()
        }
        await expect(current).not.toHaveAttribute('data-dk-glass-motion')
        await expect.poll(refraction).toBe(idle)
      }
      const root = button('影集')
      const path = card.locator('.eu-crumbs')
      const slot = path.locator('li').first()
      const normal = await root.evaluate(el => getComputedStyle(el).color)
      await slot.evaluate(el => {
        el.addEventListener('transitionrun', event => {
          if (event.target === el && event.propertyName === 'color') {
            el.dataset.fading = 'true'
          }
        })
      })
      await root.hover()
      await expect(slot).toHaveAttribute('data-fading', 'true')
      await expect(root).not.toHaveCSS('color', normal)
      assert(await root.evaluate(el => {
        const r = el.getBoundingClientRect()
        const hits = y => document.elementFromPoint(r.x + r.width / 2, y) === el
        return r.height === 32 && r.width >= 44 && hits(r.y - 5) && hits(r.bottom + 5)
      }), 'The compact crumb must still accept input above and below its painted box')
      await page.mouse.move(1, 1)
      await expect(root).toHaveCSS('color', normal)
      await root.focus()
      await page.keyboard.press('Tab')
      await page.keyboard.press('Shift+Tab')
      await expect(root).toBeFocused()
      await expect(root).toHaveCSS('outline-offset', '0px')
      await expect(root).not.toHaveCSS('outline-color', 'rgba(0, 0, 0, 0)')
      await page.keyboard.press('Enter')
      await expect(path).toBeFocused()
      await expect(path).toHaveCSS('outline-style', 'none')
      const label = path.locator('[aria-current] > span')
      await expect(label).toHaveCSS('height', '32px')
      await expect(label).not.toHaveCSS('outline-color', 'rgba(0, 0, 0, 0)')
      await page.keyboard.press('Tab')
      await expect(button('山野')).toBeFocused()
      await slot.evaluate(el => { delete el.dataset.fading })
      await page.keyboard.press('Enter')
      await expect(slot).toHaveAttribute('data-fading', 'true')
      await expect(root).toHaveCSS('color', normal)
      await button('下一页').click()
      await expect(current).toHaveText('2')

      await page.emulateMedia({ reducedMotion: 'reduce' })
      await expect(nav.locator('[data-eu-page-motion]')).toHaveCount(0)
      await button('下一页').click()
      await expect(current).toHaveText('3')
      await expect(nav.locator('[data-eu-page-motion]')).toHaveCount(0)
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await expect(nav.locator('.eu-page-marker')).toHaveCSS('animation-name', 'none')
      await expect(card.locator('.eu-show-photo[aria-hidden]')).toHaveCount(0)
      await button('上一页').click()
      await expect(current).toHaveText('2')

      // Inspect actual keyframes on insertion, even on a slow rendering frame.
      await card.evaluate(el => {
        const motions = new Set()
        const observer = new MutationObserver(() => {
          for (const animation of el.getAnimations({ subtree: true })) {
            if (!animation.animationName?.startsWith('eu-')) continue
            const name = animation.effect.target.className
            const first = animation.effect.getKeyframes()[0]
            if (typeof name === 'string' && (first.translate || first.transform)) motions.add(name)
          }
          el.dataset.motions = [...motions].join(' ')
        })
        observer.observe(el, { childList: true, subtree: true })
      })
      const dispatch = (deltaY, options = {}, times = 1) => nav.evaluate((node, [deltaY, options, times]) =>
        Array.from({ length: times }, () => node.dispatchEvent(new WheelEvent('wheel',
          { bubbles: true, cancelable: true, deltaY, ...options }))), [deltaY, options, times])
      const scroll = () => page.evaluate(() => scrollY)
      await nav.hover()
      const top = await scroll()
      await page.mouse.wheel(0, 120)
      await expect(current).toHaveText('3')
      await expect(card).toHaveAttribute('data-motions', /eu-page-number/)
      assert.equal(await scroll(), top)
      for (const bypass of [{ ctrlKey: true }, { metaKey: true }, { deltaX: 180 }, { shiftKey: true }]) {
        assert.deepEqual(await dispatch(120, bypass), [true])
      }
      await dispatch(-10, {}, 15)
      await expect(current).toHaveText('2')
      await button('上一页').press('Enter')
      await expect(current).toHaveText('1')
      await expect(card).toHaveAttribute('data-motions', /eu-page-marker/)
      assert.deepEqual(await dispatch(-120), [true])
      await root.click()
      await button('山野').click()
      await expect(card).toHaveAttribute('data-motions', /eu-show-album/)
      for (let i = 0; i < 4; i++) await button('下一页').press('Enter')
      await expect(current).toHaveText('5')
      assert.deepEqual(await dispatch(120), [true])
      // Several full wheel notches can arrive before the next frame.
      // The final event at either boundary belongs to the document.
      for (const sign of [-1, 1]) {
        assert.deepEqual(await dispatch(sign * 120, {}, 5), [false, false, false, false, true])
        await expect(current).toHaveText(sign < 0 ? '1' : '5')
      }
      await card.getByRole('status').hover()
      const before = await scroll()
      await page.mouse.wheel(0, -110)
      await expect.poll(scroll).toBeLessThan(before)
      await expect(current).toHaveText('5')

      // One decaying gesture can outlast a fixed cooldown.
      // Use device timestamps, independent of how slowly a CI frame paints.
      const burst = deltas => nav.evaluate(async (node, deltas) => {
        let time = performance.now()
        for (const deltaY of deltas) {
          const event = new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true })
          Object.defineProperty(event, 'timeStamp', { value: time += 20 })
          node.dispatchEvent(event)
          await new Promise(resolve => setTimeout(resolve, 0))
        }
      }, deltas)
      await burst([-20, -32, -31, -30, -28, -25, -22, -19, -17, -15, -13, -11, -10, -9, -8, -7, -6, -5, -4, -3, -2, -1])
      await expect(current).toHaveText('4')
      for (const n of [5, 4, 3]) {
        await dispatch(n === 5 ? 120 : -120)
        await expect(current).toHaveText(String(n))
      }
      await burst([20, 72, 86, 86, 78, 62, 48, 35, 28, 22, 17, 11, 8, 4, 1])
      await expect(current).toHaveText('4')
      await dispatch(-1, { deltaMode: 1 })
      await expect(current).toHaveText('3')

      const jump = card.getByRole('button', { name: /^跳转页码/ })
      if (skin === 'glass') await expect(jump).toHaveCSS('border-radius', '8px')
      const input = card.getByRole('textbox', { name: '页码，1 至 5' })
      const position = () => nav.evaluate(el => el.offsetTop)
      await card.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
      const start = await position()
      await checkCompactTargets(jump, 26)
      await expect(card.locator('.eu-show-count')).toHaveText(/^3\s*\/\s*5$/)
      await expect(jump).not.toHaveAttribute('title')
      await jump.hover()
      await expect(page.getByRole('tooltip')).toHaveText('输入页码跳转')
      await page.mouse.move(1, 1)
      const digit = await jump.boundingBox()
      await jump.press('Enter')
      await expect(input).toBeFocused()
      await expect(card.locator('.eu-show-count button')).toHaveCount(0)
      await expect(input).toHaveAttribute('inputmode', 'numeric')
      await expect(input).toHaveAttribute('enterkeyhint', 'go')
      assert.deepEqual(await input.boundingBox(), digit)
      if (skin === 'glass') await expect(input).toHaveCSS('border-radius', '8px')
      await checkCompactTargets(card.locator('.eu-show-count :is(input,button)'), 26)
      assert.equal(await position(), start)
      for (const [value, expected] of [['0', '0'], ['6', '6'], ['2.5', '6'], ['abc', '6'], ['', '']]) {
        await input.fill(value)
        await expect(input).toHaveValue(expected)
        await expect(input).not.toHaveAttribute('aria-invalid', 'true')
        await expect(current).toHaveText('3')
      }
      await input.press('Escape')
      await expect(jump).toBeFocused()
      for (const n of [2, 4, 2, 1, 5, 1]) {
        await jump.press('Enter')
        await expect(card.locator('.eu-show-frame > .eu-show-count input')).toHaveCount(1)
        await input.fill(String(n))
        await input.press('Enter')
        await expect(jump).toBeFocused()
        await expect(current).toHaveText(String(n))
        await expect(card.getByRole('status')).toHaveCount(1)
        if (n === 2 || n === 4) await expect(nav.locator('.eu-page-number').nth(1)).toHaveText(String(n))
      }
      await expect(card.getByRole('status')).toHaveText('雪线第 1 / 5 张')
      assert.equal(await position(), start)
      await jump.hover()
      await page.mouse.wheel(0, 120)
      await expect(current).toHaveText('2')
      await page.mouse.wheel(0, -120)
      await expect(current).toHaveText('1')
      await button('影集').click()
      if (skin === 'glass') await expect(button('海岸')).toHaveCSS('border-radius', '12px')
      await button('海岸').click()
      const coast = card.getByRole('textbox', { name: '页码，1 至 2' })
      for (const [value, expected] of [['0', '1'], ['9', '2'], ['0', '1']]) {
        await jump.click()
        await coast.fill(value)
        await expect(coast).toHaveValue(value)
        await expect(coast).not.toHaveAttribute('aria-invalid', 'true')
        await coast.press('Enter')
        await expect(current).toHaveText(expected)
        await expect(jump).toBeFocused()
      }
    } finally { await page.close() }
  }
}
