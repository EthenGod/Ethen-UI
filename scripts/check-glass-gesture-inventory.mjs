import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { expect } from '@playwright/test'

const policy = JSON.parse(readFileSync(new URL('../preview/shell/glass-gesture-policy.json', import.meta.url)))
const catalog = JSON.parse(readFileSync(new URL('../catalog.json', import.meta.url)))

/** Fail when an export, a real gallery card, or an active opt-in appears without a review entry. */
export async function checkGlassGestureInventory(browser, base) {
  const publicExports = catalog.entries.filter(entry => entry.library === 'glass').map(entry => entry.name)
  assert.deepEqual(Object.keys(policy.public).sort(), publicExports.sort())
  for (const row of [...Object.values(policy.public), ...Object.values(policy.cards), ...Object.values(policy.pages).flat()]) {
    assert.equal(row.length, 3, 'Record the trigger, direct receiver (or none), and reason')
    assert(row.every(Boolean))
  }
  const page = await browser.newPage({ viewport: { width: 1226, height: 1200 }, reducedMotion: 'reduce' })

  async function configuredPair(route) {
    const group = policy.headerPairs[route]
    const receiver = page.locator(group.parent)
    await expect(page.locator('[data-eu-glass-pair]')).toHaveCount(1)
    await expect(receiver).toHaveAttribute('data-eu-glass-pair', group.id)
    await expect(page.locator('[data-eu-glass-link]')).toHaveCount(Object.keys(group.sources).length)
    for (const { selector, mode } of Object.values(group.sources)) {
      const leaf = receiver.locator(selector)
      await expect(leaf).toHaveAttribute('data-eu-glass-link', group.id + ':' + mode)
      if (mode === 'selection') await expect(leaf.getByRole('radio')).toHaveCount(2)
    }
  }

  async function isolatedOverlay(opener, route) {
    await opener.click()
    const layer = page.getByRole('dialog')
    await expect(layer).toBeVisible()
    await expect(layer.locator('[data-eu-glass-link],[data-eu-glass-pair]')).toHaveCount(0)
    await configuredPair(route)
    await page.keyboard.press('Escape')
    await expect(layer).not.toBeVisible()
  }

  try {
    await page.goto(base + '#glass')
    await expect(page.locator('.eu-suite-root')).toHaveAttribute('data-library', 'glass')
    const ids = () => page.locator('#components [data-component]').evaluateAll(rows => rows.map(row => row.dataset.component).sort())
    await expect.poll(ids).toEqual(Object.keys(policy.cards).sort())
    await configuredPair('gallery')
    for (const [name, root] of [['接入项目', null], ['全局搜索', null], ['阅读预览', null],
      ['版面设置', null], ['新建项目', 'glass-dialog'], ['打开侧边面板', 'glass-sheet']]) {
      const host = root ? page.locator('[data-component="' + root + '"]') : page
      await isolatedOverlay(host.getByRole('button', { name, exact: true }), 'gallery')
    }
    await page.goto(base + '?sample#glass')
    await expect(page.locator('.eu-proof-root')).toHaveAttribute('data-library', 'glass')
    await configuredPair('album')
    await isolatedOverlay(page.getByRole('button', { name: '查看实现', exact: true }), 'album')
    await isolatedOverlay(page.getByRole('button', { name: '预览封面', exact: true }), 'album')
    for (const url of ['#default', '?sample#default']) {
      await page.goto('about:blank')
      await page.goto(base + url)
      await expect(page.locator(':is(.eu-suite-root,.eu-proof-root)[data-library="default"]')).toBeVisible()
      await expect(page.locator('[data-eu-glass-link],[data-eu-glass-pair]')).toHaveCount(0)
    }
    return { publicExports: publicExports.length, cards: Object.keys(policy.cards).length,
      areas: policy.pages.gallery.length + policy.pages.album.length, approvedParentPairs: 2 }
  } finally { await page.close() }
}
