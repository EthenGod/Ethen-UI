import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

const transparent = 'rgba(0, 0, 0, 0)'
const selected = ':is([aria-selected="true"],[aria-current="page"],[aria-checked="true"])'

// Read the actual fill at the selection mutation, before the browser paints
// the moving marker. Checking the final state alone misses a fading hover.
async function select(page, group, target) {
  await target.hover()
  await target.evaluate(async el => {
    await Promise.allSettled(el.getAnimations().filter(a => a.transitionProperty === 'background-color').map(a => a.finished))
  })
  await expect(target).not.toHaveCSS('background-color', transparent)
  await group.evaluate((el, selector) => {
    const observer = new MutationObserver(() => {
      const current = el.querySelector(':scope > ' + selector)
      if (!current) return
      el.dataset.firstFill = getComputedStyle(current).backgroundColor
      observer.disconnect()
    })
    delete el.dataset.firstFill
    observer.observe(el, { subtree: true, attributes: true, attributeFilter: ['aria-current', 'aria-checked', 'aria-selected'] })
  }, selected)
  await page.mouse.down()
  try { assert.equal(await target.evaluate(el => getComputedStyle(el).backgroundColor), transparent) }
  finally { await page.mouse.up() }
  await expect(group).toHaveAttribute('data-first-fill', transparent)
  await expect(target).toHaveCSS('background-color', transparent)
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
          await select(page, tabs, tab)
          await expect(tab).toHaveAttribute('aria-selected', 'true')
        }
        const card = page.locator('[data-component="buttons"]')
        await card.locator('.eu-suite-card-head button').click()
        const views = page.locator('.eu-suite-view-tabs')
        await select(page, views, views.locator('button').first())
        await page.keyboard.press('Escape')
      } else {
        const card = page.locator('[data-component="glass-segmented"]')
        const clip = card.locator('.dk-light-clip')
        const day = card.getByRole('radio', { name: '日' })
        await day.hover()
        await expect(clip).toHaveAttribute('data-on', '')
        await expect(clip).toHaveCSS('visibility', 'visible')
        await page.mouse.down()
        try { assert.equal(await clip.evaluate(el => getComputedStyle(el).visibility), 'hidden') }
        finally { await page.mouse.up() }
        await expect(day).toHaveAttribute('aria-checked', 'true')
        await expect(clip).toHaveCSS('visibility', 'hidden')
        await card.getByRole('radio', { name: '周' }).hover()
        await expect(clip).toHaveCSS('visibility', 'visible')
      }
      const nav = page.locator('[data-component$="navigation"] .eu-pages')
      await select(page, nav, nav.getByRole('button', { name: '第 3 页，共 5 页' }))
      await expect(nav.locator('[aria-current]')).toHaveText('3')
      await nav.getByRole('button', { name: '第 2 页，共 5 页' }).hover()
      await expect(nav.getByRole('button', { name: '第 2 页，共 5 页' })).not.toHaveCSS('background-color', transparent)
    } finally { await page.close() }
  }
}
