import { gallerySize } from './gallery-inventory.mjs'
// Run after review:icons and build:preview, with both static directories served.
import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

const [icons, gallery] = process.argv.slice(2)
assert(icons && gallery, 'Pass the icon review URL and the production gallery build URL')
const browser = await chromium.launch()
const errors = []
const viewport = { width: 1234, height: 1208 }

async function open(skin, options = {}) {
  const page = await browser.newPage({ viewport, ...options })
  page.setDefaultTimeout(8000)
  page.on('pageerror', err => errors.push(err.message))
  await page.addInitScript(() => {
    window.samples = []
    const record = e => {
      const target = e.target.closest('[data-icon],.eu-icon-stage')
      if (target) window.samples.push(target.dataset.icon ?? 'stage')
    }
    document.addEventListener('transitionrun', record)
    document.addEventListener('animationstart', record)
  })
  await page.goto(icons + '#' + skin)
  await expect(page.locator('main')).toHaveAttribute('data-skin', skin)
  return page
}

async function drawings(locator) {
  return locator.evaluateAll(nodes => nodes.map(svg => ({
    id: svg.dataset.euIconAction, parts: svg.innerHTML,
    width: svg.getBoundingClientRect().width, height: svg.getBoundingClientRect().height,
  })).sort((a,b) => a.id.localeCompare(b.id)))
}

async function verify(skin) {
  const page = await open(skin)
  const source = await browser.newPage({ viewport })
  await source.goto(gallery + '#' + skin)
  await source.getByRole('button', { name:'全局搜索', exact:true }).click()
  const results = source.locator('.eu-spot-item-icon svg')
  await expect(results).toHaveCount(gallerySize(skin))
  // The palette translates in. During that movement a screen-space DOMRect
  // can be 18.00006px high. Compare the exact resting boxes and SVG nodes.
  const originals = await drawings(page.locator('[data-icon] .eu-spot-item-icon svg'))
  await expect.poll(() => drawings(results)).toEqual(originals)
  const repo = await drawings(page.locator('[data-icon=repository] svg'))
  await expect.poll(() => drawings(source.locator('.eu-suite-repository svg'))).toEqual(repo)
  await source.close()
  const items = page.locator('[data-icon]')
  const ids = await items.evaluateAll(nodes => nodes.map(el => el.dataset.icon))
  assert.equal(new Set(ids).size, ids.length)
  for (const id of ids) {
    const item = page.locator('[data-icon="' + id + '"]')
    await page.evaluate(() => { window.samples = [] })
    await item.click()
    await expect(item).toHaveAttribute('aria-pressed','true')
    await expect.poll(() => page.evaluate(() => window.samples)).toEqual(expect.arrayContaining([id, 'stage']))
    const original = await item.locator('svg').boundingBox()
    const zoom = await page.locator('aside .eu-icon-zoom svg').boundingBox()
    assert.equal(zoom.width, original.width * 4, id)
    assert.equal(zoom.height, original.height * 4, id)
    await expect(page.locator('aside h2 span')).toHaveText(original.width + ' px')
  }
  await page.getByRole('button', { name:/本轮调整 \d+/ }).click()
  const count = skin === 'glass' ? 11 : 14
  await expect(items).toHaveCount(count)
  await expect(items.locator('.eu-icon-dot')).toHaveCount(count)
  await expect(page.locator('[data-icon=repository]')).toBeVisible()
  assert.equal(new URL(page.url()).searchParams.get('changed'), '1')
  await page.reload()
  await expect(items).toHaveCount(count)
  await page.getByRole('button', { name:'隐藏名称' }).click()
  await expect(items.locator('small')).toHaveCount(0)
  await page.getByRole('button', {name:'切换浅色'}).click()
  await expect(page.locator('main')).toHaveAttribute('data-light','true')
  const replay = page.getByRole('button', {name:'重播动效'})
  await replay.press('Enter')
  await expect.poll(() => page.evaluate(() => window.samples)).toContain('slider')
  await page.getByRole('button', { name:'减少动效' }).click()
  await page.evaluate(() => { window.samples = [] })
  await items.first().press('Space')
  await expect(page.locator('aside [data-eu-icon-action]')).toHaveCSS('--eu-icon-engaged','1')
  await expect(page.locator('aside [data-eu-icon-action]')).toHaveCSS('--eu-icon-engaged','0')
  assert.deepEqual(await page.evaluate(() => window.samples), [])
  console.log(skin, { played: ids.length, changed: count, drawings: gallerySize(skin) })
  await page.close()
}

try {
  for (const skin of ['default', 'glass']) await verify(skin)
  const page = await open('default', { hasTouch:true, reducedMotion:'reduce' })
  await page.getByRole('link', {name:'液态玻璃'}).tap()
  await expect(page.locator('main')).toHaveAttribute('data-skin','glass')
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height:800 })
    await page.locator('[data-icon="switch"]').tap()
    await page.locator('[data-icon="empty"]').tap()
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    const zoom = await page.locator('.eu-icon-zoom svg').boundingBox()
    const frame = await page.locator('.eu-icon-stage').boundingBox()
    assert(zoom.x >= frame.x && zoom.x + zoom.width <= frame.x + frame.width, 'Clipped icon at ' + width)
    assert(frame.y >= 0 && frame.y + frame.height <= 800, 'Inspector outside viewport at ' + width)
  }
  assert.deepEqual(await page.evaluate(() => window.samples), [])
  assert.deepEqual(errors, [])
  console.log('Touch, narrow windows, system and app reduced motion passed')
} finally { await browser.close() }
