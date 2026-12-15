import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

// Record the real transitions, even if a busy renderer completes them
// between two Playwright calls. No elapsed-time guesses or animation mocks.
async function watch(page) {
  await page.evaluate(() => {
    const events = []
    window.detailEvents = events
    document.addEventListener('transitionrun', event => {
      const el = event.target
      const property = event.propertyName
      if (el.matches('.tabs__panel') && property === 'opacity') {
        const boxes = [...el.parentNode.querySelectorAll('.tabs__panel')].map(panel => {
          const rect = panel.getBoundingClientRect()
          return { inert: panel.inert, x: rect.x, y: rect.y }
        })
        events.push({ kind: el.inert ? 'out' : 'in', boxes })
      } else if (el.matches('.slider__thumb') && property === 'left') events.push({ kind: 'thumb' })
      else if (el.matches('.slider__fill') && property === 'width') events.push({ kind: 'fill' })
      else if (el.matches('[data-panel]') && property === 'flex-grow') events.push({ kind: 'split' })
      else if (el.matches('.eu-document-scrollbar') && property === '--eu-doc-unlocked') {
        events.push({ kind: 'rail' })
      }
    })
  })
}

async function picker(page, glass, reduced) {
  const trigger = glass ? page.locator('[data-component="glass-select"] select')
    : page.getByRole('button', { name: /强调色/ })
  const rail = page.locator('.eu-document-scrollbar')
  await trigger.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await trigger.hover()
  await expect(rail).toHaveCSS('opacity', '1')

  const geometry = () => trigger.evaluate(el => [el, document.querySelector('.eu-suite-main')].map(node => {
    const { x, width } = node.getBoundingClientRect()
    return [x, width]
  }))
  const before = await geometry()
  await trigger.click()
  await expect(rail).toHaveCSS('opacity', '0')
  assert.deepEqual(await geometry(), before)
  await page.keyboard.press('Escape')
  await expect(rail).toHaveCSS('opacity', '1')
  await expect(trigger).toBeFocused()
  assert.deepEqual(await geometry(), before)
  const count = await page.evaluate(() => window.detailEvents.filter(e => e.kind === 'rail').length)
  assert.equal(count, reduced ? 0 : 2)
}

async function glassControls(page) {
  const card = page.locator('[data-component="glass-slider"]')
  await card.getByRole('button', { name: '沉浸' }).click()
  const volume = card.getByRole('slider', { name: '音量', exact: true })
  await expect(volume).toHaveValue('90')
  await expect(volume).toHaveAttribute('aria-valuetext', '90 %')
  await expect(card.locator('.dk-range label')).toHaveCount(0)
  await volume.press('Home')
  await expect(card.locator('svg[data-muted]')).toHaveCount(1)
  const open = page.getByRole('button', { name: '打开侧边面板', exact: true })
  await open.click()
  const sheet = page.getByRole('dialog', { name: '外观与偏好' })
  const intensity = sheet.getByRole('slider', { name: '强度' })
  await expect(intensity).toHaveValue('72')
  for (const scope of [card, sheet]) {
    const range = scope.locator('.dk-range')
    await expect(range.locator('.dk-slider-endpoints')).toHaveCount(0)
    assert(await range.evaluate(el => {
      const rail = el.querySelector('.dk-slider-control').getBoundingClientRect()
      const output = el.querySelector('output').getBoundingClientRect()
      return rail.right < output.left && Math.abs(rail.y + rail.height / 2 - output.y - output.height / 2) < 1 &&
        el.scrollWidth <= el.clientWidth + 1
    }))
  }
  const track = sheet.locator('.dk-slider-rail')
  // The entering flag clears when the sheet starts sliding. Sample the rail
  // only once the panel has landed and its pointer target is actionable.
  await expect(page.locator('.dk-dialog[data-variant="sheet"]')).toHaveCSS('transform', 'none')
  await sheet.locator('.eu-slider-hit').click({ trial: true })
  const box = await track.boundingBox()
  await page.mouse.click(box.x + box.width * .3, box.y + box.height / 2)
  await expect(intensity).toHaveValue('30')
  await intensity.press('End')
  await expect(sheet.locator('output')).toHaveText('100 %')
  await page.keyboard.press('Escape')
  await expect(open).toBeFocused()
}

async function defaultControls(page, reduced) {
  const tabs = page.locator('.eu-show-tabs-demo')
  await tabs.getByRole('tab', { name: '浏览' }).click()
  await expect(tabs.locator('.tabs__panel')).toHaveCount(1)
  await expect(tabs.getByRole('tabpanel')).toContainText('颜色与间距')
  const overlap = await page.evaluate(() => window.detailEvents.find(event => event.boxes?.length === 2))
  if (!reduced) {
    assert(overlap, 'Both panels should share a track while fading')
    const [a, b] = overlap.boxes
    assert(a.inert !== b.inert && Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1)
  }
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowLeft')
  await expect(tabs.locator('.tabs__panel')).toHaveCount(1)
  await expect(tabs.getByRole('tabpanel')).toContainText('颜色与间距')
  const volume = page.getByRole('slider', { name: '音量' })
  await volume.press('Home')
  await expect(volume).toHaveValue('0')
  await expect(page.locator('.eu-show-slider-demo svg[data-muted]')).toHaveCount(1)
  const track = page.locator('.eu-show-slider-demo .slider__track').first()
  await track.scrollIntoViewIfNeeded()
  const rect = await track.boundingBox()
  const y = rect.y + rect.height / 2
  await page.mouse.move(rect.x + rect.width * .4, y)
  await page.mouse.down()
  await page.mouse.move(rect.x + rect.width * .7, y, { steps: 4 })
  await expect(track).toHaveAttribute('data-eu-direct', '')
  const thumb = await track.locator('.slider__thumb').boundingBox()
  assert(Math.abs(thumb.x + thumb.width / 2 - rect.x - rect.width * .7) < 2)
  await page.mouse.up()
  await expect(track).not.toHaveAttribute('data-eu-direct', '')
  const handle = page.getByRole('separator', { name: '调整演示分栏宽度' })
  const start = await handle.boundingBox()
  await handle.press('ArrowRight')
  await expect.poll(async () => (await handle.boundingBox()).x).toBeGreaterThan(start.x)
  const events = await page.evaluate(() => window.detailEvents.map(e => e.kind))
  for (const action of ['out', 'in', 'thumb', 'fill', 'split']) assert.equal(events.includes(action), !reduced, action)
}

export async function checkDetailMotion(browser, base) {
  const results = []
  for (const library of ['default', 'glass']) {
    for (const reduced of [false, true]) {
      const page = await browser.newPage({ viewport: { width: reduced ? 390 : 1234, height: reduced ? 800 : 1208 },
        reducedMotion: reduced ? 'reduce' : 'no-preference' })
      try {
        await page.goto(base + '#' + library)
        const repository = page.locator('a[aria-label="打开 GitHub 仓库"]')
        await expect(repository).toHaveAttribute('href', 'https://github.com/EthenGod/Ethen-UI')
        const icon = repository.locator('svg[data-eu-icon-action="repository"]')
        await expect(icon).toHaveCount(1)
        await expect(icon.locator(':scope > path')).toHaveCount(2)
        await watch(page)
        const glass = library === 'glass'
        await picker(page, glass, reduced)
        if (glass) await glassControls(page)
        else await defaultControls(page, reduced)
        const main = page.locator('.eu-suite-main')
        const gap = glass ? 10 : 12
        const reserved = await main.evaluate(el => innerWidth - el.getBoundingClientRect().width)
        assert.equal(reserved, 0)
        // Navigating to the sample creates a fresh document.
        const transitions = await page.evaluate(() => window.detailEvents.map(e => e.kind))
        const layout = reduced ? 'reserve' : 'overlay'
        const sample = page.getByRole('link', { name: '交互样板', exact: true })
        const back = page.getByRole('link', { name: '组件目录', exact: true })
        assert.equal(new URL(await sample.getAttribute('href'), page.url()).searchParams.has('rail'), false)
        await page.goto(base + '?rail=' + layout + '#' + library)
        for (const link of [sample, back]) {
          await link.click()
          await expect(link === sample ? back : sample).toBeVisible()
          assert.equal(new URL(page.url()).searchParams.get('rail'), layout)
          await expect(page.locator('html')).toHaveAttribute('data-eu-document-layout', layout)
        }
        await page.mouse.move(100, 180)
        await expect.poll(() => main.evaluate(el => innerWidth - el.getBoundingClientRect().width))
          .toBe(reduced ? gap : 0)
        results.push({ library, reduced, transitions })
      } finally { await page.close() }
    }
  }
  return results
}
