import assert from 'node:assert/strict'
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
      const root = button('影集')
      await root.hover()
      const sizes = await root.evaluate(el => [el.offsetHeight, parseFloat(getComputedStyle(el, '::before').height)])
      assert(sizes[0] >= 44 && sizes[1] < sizes[0] && sizes[1] >= 30)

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
      await card.getByRole('status').hover()
      const before = await scroll()
      await page.mouse.wheel(0, -110)
      await expect.poll(scroll).toBeLessThan(before)
      await expect(current).toHaveText('5')
    } finally { await page.close() }
  }
}
