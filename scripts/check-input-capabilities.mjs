import assert from 'node:assert/strict'
import { checkAdaptiveLayout, checkAdaptiveSuggestions, checkDeviceLayout } from './check-device-layout.mjs'
import { chromium, expect } from '@playwright/test'

// Playwright hasTouch replaces the primary mouse. Blink's capability flags
// let both devices coexist, without changing any stylesheet under test.
export function launchMixedPointers(primary = 'fine') {
  const fine = primary === 'fine'
  const flags = ['availablePointerTypes=6', 'availableHoverTypes=3', 'maxTouchPoints=5',
    'primaryPointerType=' + (fine ? 4 : 2), 'primaryHoverType=' + (fine ? 2 : 1)]
  return chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--blink-settings=' + flags.join(',')] })
}

async function checkSwitch(page, skin, { touch, mouse }) {
  const glass = skin === 'glass'
  const group = page.locator(glass ? '[data-component="glass-switch"]' : '.eu-show-selection-demo')
  const target = group.locator(glass ? '.eu-glass-switch' : '.eu-toggle-field').first()
  const input = group.getByRole('switch').first()
  await target.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const before = await input.isChecked()
  const box = await target.boundingBox()
  assert(box.height >= 44)
  if (touch) {
    if (mouse) await target.hover()
    // The edge is outside the painted switch. Verify the actual hit area.
    const client = await page.context().newCDPSession(page)
    const point = { x: box.x + box.width / 2, y: box.y + 3 }
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await client.detach()
    await expect(input).toBeChecked({ checked: !before })
    // A parked mouse can leave :hover active after the finger lifts.
    const control = target.locator(glass ? '.dk-switch' : '.switch__control')
    await expect.poll(() => control.evaluate((el, glass) => {
      const css = getComputedStyle(el)
      const [paint, base] = glass
        ? ['--eu-switch-track-ink', el.hasAttribute('data-checked') ? '--dk-switch-on' : '--dk-switch-off']
        : ['--switch-control-bg-hover', '--switch-control-bg']
      return css.getPropertyValue(paint).trim() === css.getPropertyValue(base).trim()
    }, glass)).toBe(true)
    if (mouse) await page.mouse.move(10, 10)
  }
  if (mouse) {
    await target.hover()
    if (!glass) {
      await expect.poll(() => target.locator('.switch__control').evaluate(el => {
        const css = getComputedStyle(el)
        return css.getPropertyValue('--switch-control-bg-hover') !== css.getPropertyValue('--switch-control-bg')
      })).toBe(true)
    } else {
      const track = target.locator('.dk-switch')
      await expect(track).toHaveCSS('height', '22px')
      await expect.poll(() => track.evaluate(el => {
        const css = getComputedStyle(el)
        const ink = el.hasAttribute('data-checked') ? '--dk-switch-on-hover' : '--dk-switch-off-hover'
        return css.getPropertyValue('--eu-switch-track-ink').trim() === css.getPropertyValue(ink).trim()
      })).toBe(true)
    }
    await target.click()
    await expect(input).toBeChecked({ checked: touch ? before : !before })
  }
  assert.equal((await target.boundingBox()).height, box.height)
}

async function checkTargets(page, selectors) {
  for (const selector of selectors) {
    const heights = await page.locator(selector).evaluateAll(items =>
      items.filter(el => el.getClientRects().length).map(el => el.offsetHeight))
    assert(heights.length && heights.every(height => height >= 44), selector + ': ' + heights)
  }
}

// A compact surface must respond up to both edges of its 44px target.
export async function checkCompactTargets(locator, maxHeight) {
  const boxes = await locator.evaluateAll(nodes => nodes.filter(el => el.getClientRects().length).map(el => {
    const r = el.getBoundingClientRect()
    const hits = [[21, 0], [-21, 0], [0, 21], [0, -21]].every(([dx, dy]) => {
      const hit = document.elementFromPoint(r.x + r.width / 2 + dx, r.y + r.height / 2 + dy)
      return el.contains(hit) || hit?.control === el
    })
    return { name: el.ariaLabel || el.textContent, height: r.height, hits }
  }))
  assert(boxes.length && boxes.every(b => b.height <= maxHeight && b.hits), JSON.stringify(boxes))
}

async function checkCardActions(page) {
  const actions = page.locator('.eu-suite-card :is(.eu-suite-card-head,.eu-suite-card-foot) > button')
  const boxes = await actions.evaluateAll(nodes => nodes.map(el => {
    const card = el.closest('.eu-suite-card').getBoundingClientRect()
    const box = el.getBoundingClientRect()
    const edge = el.closest('header') ? box.top - card.top : card.bottom - box.bottom
    const hit = getComputedStyle(el, '::after')
    return [box.width, box.height, parseFloat(hit.width), parseFloat(hit.height), edge, card.right - box.right]
  }))
  assert(boxes.length && boxes.every(([w, h, hitW, hitH, edge, end]) =>
    w === 28 && h === 28 && hitW >= 44 && hitH >= 44 && Math.abs(edge - end) < 1),
    JSON.stringify(boxes))
  const card = page.locator('[data-component$="navigation"]')
  await card.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await checkCompactTargets(card.locator(':is(header,footer) > button'), 28)
}

export async function checkInputCapabilities(browser, base) {
  const results = []
  for (const primary of ['fine', 'coarse']) for (const mixed of [false, true]) {
    const touch = mixed || primary === 'coarse'
    const mouse = mixed || primary === 'fine'
    const engine = mixed ? await launchMixedPointers(primary) : browser
    const page = await engine.newPage({ viewport: { width: 1234, height: 1261 }, reducedMotion: 'no-preference', hasTouch: touch && !mixed })
    try {
      const actual = await page.evaluate(() => ['pointer: fine', 'any-pointer: coarse', 'any-pointer: fine',
        'hover: hover', 'any-hover: hover'].map(query => matchMedia('(' + query + ')').matches))
      assert.deepEqual(actual, [primary === 'fine', touch, mouse, primary === 'fine', mouse])
      for (const skin of ['default', 'glass']) {
        await page.goto(base + '?rail=overlay#' + skin)
        await page.locator('.eu-suite-grid[data-library="' + skin + '"]').waitFor()
        await page.evaluate(() => document.fonts.ready)
        const gallery = !touch && await checkDeviceLayout(page, false)
        const adaptive = !touch && skin === 'default' && await checkAdaptiveLayout(page)
        const suggestions = !touch && await checkAdaptiveSuggestions(page)
        if (skin === 'default') {
          const rows = await page.locator('.eu-show-selection-demo :is(.eu-toggle-field,.checkbox)').evaluateAll(
            items => items.map(el => el.getBoundingClientRect()).map(r => [r.top, r.height]))
          const step = 44
          assert.deepEqual(rows.map(([, h]) => h), Array(5).fill(step))
          assert.deepEqual(rows.slice(1).map(([y], i) => y - rows[i][0]), [step, step + 17, step, step])
        }
        await checkTargets(page, ['.eu-suite-footer :is(.eu-toggle-field,.eu-glass-switch)'])
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
        await checkCompactTargets(page.locator('.eu-suite-header-actions > :is(button,a), .eu-suite-libraries button'), 34)
        await checkCompactTargets(page.locator('.eu-suite-examples > :is(a,button)'), 34)
        if (skin === 'glass') await checkCompactTargets(page.locator('.eu-suite-scenes button'), 34)
        const gaps = await page.locator('.eu-suite-libraries :is(.toggle-button-group,.dk-segments)').evaluate(group => {
          const css = getComputedStyle(group)
          return [css.paddingLeft, css.paddingTop, css.columnGap]
        })
        assert.deepEqual(gaps, ['2px', '2px', '2px'])
        await checkCardActions(page)
        if (mouse) {
          const repository = page.locator('.eu-suite-repository')
          await repository.hover()
          await expect(repository.locator('[data-eu-icon-action]')).toHaveCSS('--eu-icon-engaged', '1')
        }
        await checkSwitch(page, skin, { touch, mouse })
        await page.getByRole('link', { name: '交互样板', exact: true }).click()
        await page.locator('.eu-proof-settings').waitFor()
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
        await checkCompactTargets(page.locator('.eu-proof-catalog, .eu-proof-header button, .eu-proof-heading button'), 34)
        await checkTargets(page, ['.eu-proof-states button', '.eu-proof-footer :is(.eu-toggle-field,.eu-glass-switch)'])
        const sample = !touch && await checkDeviceLayout(page, true)
        results.push({ primary, mixed, skin, gallery, sample, adaptive, suggestions })
      }
    } finally {
      await page.close()
      if (mixed) await engine.close()
    }
  }
  return results
}
