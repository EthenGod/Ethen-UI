import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

function geometry(card) {
  return card.evaluate(node => {
    const rect = el => {
      const { x, y, width, height } = el.getBoundingClientRect()
      return { x, y, width, height }
    }
    return {
      frame: rect(node), neighbor: rect(node.nextElementSibling ?? node.previousElementSibling),
      contents: Array.from(node.querySelectorAll(':scope > *, .eu-lg-content, .eu-suite-card-head h2, .eu-suite-card-foot code'), rect),
    }
  })
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

function partError(before, held) {
  const xScale = held.frame.width / before.frame.width
  const yScale = held.frame.height / before.frame.height
  return Math.max(...held.contents.map((part, i) => distance(part, {
    x: held.frame.x + (before.contents[i].x - before.frame.x) * xScale,
    y: held.frame.y + (before.contents[i].y - before.frame.y) * yScale,
  })))
}

/** Test the card's outer layer and the independently mounted demo through real pointer input. */
export async function checkGlassCardDrag(page) {
  const card = page.locator('[data-component="glass-buttons"]')
  const add = card.getByRole('button', { name: '添加到项目', exact: true })
  await card.scrollIntoViewIfNeeded()
  const results = []
  for (const [origin, target] of [
    ['title', card.getByRole('heading')], ['stage', card.locator('.eu-suite-stage')],
    ['footer', card.locator('.eu-suite-card-foot code')],
  ]) {
    const box = await target.boundingBox()
    const x = box.x + (origin === 'stage' ? 5 : box.width / 2)
    const y = box.y + (origin === 'stage' ? 5 : box.height / 2)
    await page.mouse.move(x, y)
    const before = await geometry(card)
    await page.mouse.down()
    try {
      await expect(card).toHaveAttribute('data-dk-glass-contact', '')
      // Let the press scale settle before measuring the held frame.
      await page.waitForTimeout(460)
      await page.mouse.move(x + 95, y + 6, { steps: 5 })
      await expect(card).toHaveAttribute('data-dk-glass-dragging', '')
      const held = await geometry(card)
      const travel = distance(before.frame, held.frame)
      const mismatch = partError(before, held)
      assert(travel > .6, origin + ' press must move the card')
      assert(mismatch < .25, origin + ' detached part from card by ' + mismatch + 'px')
      assert(distance(before.neighbor, held.neighbor) < .2, 'Only the grabbed card should move')
      results.push({ origin, travel, partError: mismatch })
    } finally { await page.mouse.up() }
    await expect(card).not.toHaveAttribute('data-dk-glass-motion', '')
    await expect(add).toBeVisible()
    const restored = await geometry(card)
    assert(distance(restored.frame, before.frame) < .2, 'Card must return to rest')
  }
  await add.click()
  await expect(card.getByRole('button', {name: '已添加', exact: true})).toBeVisible()
  const selection = await checkGlassCardSelection(page)
  // Open a card-local control while its containing frame is returning.
  const modalCard = page.locator('[data-component="glass-dialog"]')
  const trigger = modalCard.getByRole('button', {name: '新建项目', exact: true})
  await trigger.scrollIntoViewIfNeeded()
  const title = await modalCard.getByRole('heading').boundingBox()
  await page.mouse.move(title.x + 3, title.y + 3)
  await page.mouse.down()
  await page.mouse.move(title.x + 90, title.y + 5, {steps: 4})
  await page.mouse.up()
  await trigger.press('Enter')
  const dialog = page.getByRole('dialog', {name: '新建项目', exact: true})
  await expect(dialog).toBeVisible()
  const backdrop = await dialog.evaluate(panel => {
    const shade = panel.closest('.eu-glass-overlay')
    const rect = shade.getBoundingClientRect()
    return { standalone: !shade.closest('[data-component]'),
      matchesScene: panel.closest('[data-dk-theme]').dataset.dkMode === document.querySelector('.eu-suite-glass').dataset.dkMode,
      coversViewport: rect.x < 1 && rect.y < 1 && rect.right >= document.documentElement.clientWidth - 1 && rect.bottom >= innerHeight - 1 }
  })
  assert(backdrop.standalone && backdrop.coversViewport && backdrop.matchesScene, 'Fixed card overlay must inherit the scene and escape the moving group')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
  return { results, selection, backdrop }
}

/** Preserve native drag selection as the nested field expands under the pointer. */
export async function checkGlassCardSelection(page) {
  const fieldCard = page.locator('[data-component="glass-fields"]')
  const field = fieldCard.getByRole('textbox', { name: '项目名称' })
  await field.fill('abcdefghijklmnop原生选字')
  await fieldCard.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  // Let Playwright require a stable painted input and wait for its hit target.
  // Immediately reading the rect after scrolling can aim at an older frame.
  const start = { x: 36, y: (await field.boundingBox()).height / 2 }
  await field.hover({ position: start })
  const fieldBox = await field.boundingBox()
  const origin = await field.evaluate(el => el.style.transformOrigin)
  const point = { x: fieldBox.x + start.x, y: fieldBox.y + start.y }
  await expect.poll(() => field.evaluate((el, { x, y }) =>
    el.ownerDocument.elementFromPoint(x, y) === el, point)).toBe(true)
  const fieldY = point.y
  await page.mouse.move(point.x, point.y)
  await page.mouse.down()
  let selection
  try {
    await expect(field).toHaveAttribute('data-dk-glass-contact', '')
    await expect.poll(() => field.evaluate(el => parseFloat(getComputedStyle(el).scale))).toBeGreaterThan(1.005)
    await page.mouse.move(fieldBox.x + 112, fieldY, { steps: 7 })
    const hasRange = await field.evaluate(el => el.selectionStart < el.selectionEnd)
    assert(hasRange, 'The pressed field displaced the native selection anchor')
    await page.mouse.move(fieldBox.x + fieldBox.width + 10, fieldY, { steps: 8 })
    assert.equal(await fieldCard.getAttribute('data-dk-glass-contact'), null)
    selection = await field.evaluate(el => [el.selectionStart, el.selectionEnd, el.value.length])
    assert(selection[0] > 0 && selection[0] < selection[1] && selection[1] === selection[2])
  } finally { await page.mouse.up() }
  await page.keyboard.type('Z')
  assert.equal((await field.inputValue()).length, selection[0] + 1)
  await expect(field).not.toHaveAttribute('data-dk-glass-motion', '')
  assert.equal(await field.evaluate(el => el.style.transformOrigin), origin)
  return selection
}

/** A card in motion must never become the containing block for a fixed dialog. */
export async function checkFilteredGlassOverlay(page) {
  const card = page.locator('[data-component="glass-dialog"]')
  const trigger = card.getByRole('button', { name: '新建项目', exact: true })
  const search = page.getByRole('combobox', { name: '搜索组件', exact: true })
  const clear = page.getByRole('button', { name: '清空组件搜索', exact: true })
  await page.locator('#components').evaluate(section => {
    const header = document.querySelector('.eu-suite-header').getBoundingClientRect()
    window.scrollBy({ top: section.getBoundingClientRect().top - header.bottom - 10, behavior: 'instant' })
  })

  async function clickPainted(button) {
    const point = await button.evaluate(el => {
      const rect = el.getBoundingClientRect()
      const x = rect.left + rect.width / 2
      const y = rect.top + rect.height / 2
      return { x, y, hit: el.contains(document.elementFromPoint(x, y)) }
    })
    assert(point.hit, 'The restored control must be the actual hit target')
    await page.mouse.click(point.x, point.y)
  }

  async function openDuringTravel(changeFilter) {
    // The 160ms transition can finish before Playwright returns from a real click.
    // Observe new browser animations before sending input, then hold the actual moving card.
    const capture = await card.evaluateHandle(el => {
      const previous = new Set(el.getAnimations())
      const held = new Promise(resolve => {
        const deadline = performance.now() + 4000
        function sample() {
          const moves = el.getAnimations().filter(animation => !previous.has(animation) &&
            animation.effect.getKeyframes().some(frame => 'transform' in frame))
          if (moves.length) {
            for (const animation of moves) { animation.pause(); animation.currentTime = 54 }
            resolve(true)
          } else if (performance.now() >= deadline) resolve(false)
          else requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
      })
      return { held }
    })
    try {
      await changeFilter()
      assert(await capture.evaluate(({ held }) => held), 'Expected the real card movement to be in flight')
    } finally { await capture.dispose() }
    await clickPainted(trigger)
    const dialog = page.getByRole('dialog', { name: '新建项目', exact: true })
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveCSS('opacity', '1')
    await expect(dialog.getByRole('heading', { name: '新建项目' })).toBeVisible()
    const bounds = await dialog.evaluate(el => {
      const overlay = el.closest('.eu-glass-overlay')
      const rect = overlay.getBoundingClientRect()
      return {
        viewport: !overlay.closest('.eu-suite-card') && Math.abs(rect.left) < 1 && Math.abs(rect.top) < 1 &&
          rect.right >= document.documentElement.clientWidth - 1 && rect.bottom >= innerHeight - 1,
        corner: overlay.contains(document.elementFromPoint(5, innerHeight - 5)),
      }
    })
    assert(bounds.viewport && bounds.corner, 'The dialog must cover and receive clicks across the viewport')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
    return bounds
  }

  const filtered = await openDuringTravel(() => search.fill('弹窗'))
  const restored = await openDuringTravel(() => clear.click())
  await search.fill('滑块')
  await clear.click()
  const neighbor = page.locator('[data-component="glass-buttons"]')
  await clickPainted(neighbor.getByRole('button', { name: '添加到项目', exact: true }))
  await expect(neighbor.getByRole('button', { name: '已添加', exact: true })).toBeVisible()
  return { filtered, restored, neighborActivated: true }
}
