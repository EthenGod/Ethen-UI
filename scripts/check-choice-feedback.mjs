import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

const transparent = 'rgba(0, 0, 0, 0)'

// Listen before the press so even a short fade on a slow CI frame is
// measured. A stale hover or an instant cut must both fail.
async function select(target, { layer = target, pseudo = '', property = 'background-color' } = {}) {
  const fill = () => layer.evaluate((el, [property, pseudo]) =>
    getComputedStyle(el, pseudo || null).getPropertyValue(property), [property, pseudo])
  await target.hover()
  if (property === 'opacity') await expect.poll(fill).toBe('1')
  else {
    await expect.poll(fill).not.toBe(transparent)
    await target.evaluate(el => Promise.allSettled(el.getAnimations()
      .filter(a => a.transitionProperty === 'background-color').map(a => a.finished)))
  }
  await layer.evaluate((el, [property, pseudo]) => {
    delete el.dataset.exitMs
    function done(event) {
      if (event.target !== el || event.propertyName !== property || event.pseudoElement !== pseudo) return
      el.dataset.exitMs = String(event.elapsedTime * 1000)
      el.removeEventListener('transitionend', done)
    }
    el.addEventListener('transitionend', done)
  }, [property, pseudo])
  await target.click()
  await expect(layer).toHaveAttribute('data-exit-ms', /.+/)
  const ms = Number(await layer.getAttribute('data-exit-ms'))
  assert(ms > 0 && ms < 100, 'Hover should fade before the selection arrives: ' + ms)
  await expect.poll(fill).toBe(property === 'opacity' ? '0' : transparent)
}

export async function checkChoiceFeedback(browser, baseUrl) {
  for (const skin of ['default', 'glass']) {
    const page = await browser.newPage({ viewport: { width: 1189, height: 1261 } })
    try {
      await page.goto(baseUrl + '?mode=dark#' + skin)
      if (skin === 'default') {
        const tabs = page.locator('.eu-show-tabs-demo [role="tablist"]')
        const gap = await tabs.getByRole('tab').evaluateAll(items =>
          items[1].getBoundingClientRect().left - items[0].getBoundingClientRect().right)
        assert(Math.abs(gap - 4) < 0.1)
        for (const name of ['浏览', '最近']) {
          const tab = tabs.getByRole('tab', { name })
          await select(tab)
          await expect(tab).toHaveAttribute('aria-selected', 'true')
        }
        const card = page.locator('[data-component="buttons"]')
        await card.locator('.eu-suite-card-head button').click()
        const views = page.locator('.eu-suite-view-tabs')
        await select(views.locator('button').first())
        await page.keyboard.press('Escape')
      } else {
        const card = page.locator('[data-component="glass-segmented"]')
        const clip = card.locator('.dk-light-clip')
        const day = card.getByRole('radio', { name: '日' })
        await select(day, { layer: clip, property: 'opacity' })
        await expect(day).toHaveAttribute('aria-checked', 'true')
        await card.getByRole('radio', { name: '周' }).hover()
        await expect(clip).toHaveCSS('opacity', '1')
      }
      const card = page.locator('[data-component$="navigation"]')
      const nav = card.locator('.eu-pages')
      const number = n => nav.getByRole('button', { name: '第 ' + n + ' 页，共 5 页' })
      // 5 → 3 moves the clicked number and the marker in opposite directions.
      await card.locator('.eu-show-jump').click()
      const input = card.locator('.eu-show-count input')
      await input.fill('5')
      await input.press('Enter')
      await expect(nav.locator('[aria-current]')).toHaveText('5')
      const three = number(3)
      await nav.evaluate(el => {
        el.addEventListener('animationend', event => {
          if (event.animationName === 'eu-page-slide' && event.target.matches('.eu-page-marker')) {
            el.dataset.slideMs = String(event.elapsedTime * 1000)
          }
        })
      })
      await select(three, { pseudo: '::before', property: 'opacity' })
      await expect(nav.locator('[aria-current]')).toHaveText('3')
      await expect(nav).toHaveAttribute('data-slide-ms', /.+/)
      assert(Number(await three.getAttribute('data-exit-ms')) < Number(await nav.getAttribute('data-slide-ms')))
      await number(2).hover()
      await expect.poll(() => number(2).evaluate(el => getComputedStyle(el, '::before').opacity)).toBe('1')
    } finally { await page.close() }
  }
}
