import { expect } from '@playwright/test'

async function checkScaledSwitch(page, label) {
  const track = label.locator('.dk-switch')
  const input = label.getByRole('switch')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  try {
    for (const dir of ['ltr', 'rtl']) {
      await label.evaluate((el, dir) => {
        el.style.removeProperty('direction')
        el.style.zoom = '2'
        el.dir = dir
      }, dir)
      if (!await input.isChecked()) await input.press('Space')
      await track.scrollIntoViewIfNeeded()
      const box = await track.boundingBox()
      expect(box.width).toBeCloseTo(88, 0)
      const x = box.x + (dir === 'rtl' ? 28 : 60), y = box.y + box.height / 2
      const center = () => track.locator('.dk-thumb').evaluate(el => {
        const rect = el.getBoundingClientRect()
        return rect.left + rect.width / 2
      })
      await expect.poll(center).toBeCloseTo(x, 0)
      // At double size 12 screen pixels are short of the midpoint. Release
      // on the same side, then cross it with a 20px drag.
      for (const distance of [12, 20]) {
        const target = x + (dir === 'rtl' ? distance : -distance)
        await page.mouse.move(x, y)
        await page.mouse.down()
        try {
          await page.mouse.move(target, y)
          await expect(track).toHaveAttribute('data-eu-switch-dragging', '')
          await expect.poll(center).toBeCloseTo(target, 0)
        } finally { await page.mouse.up() }
        await expect(input).toBeChecked({ checked: distance < 16 })
      }
    }
  } finally { await page.emulateMedia({ reducedMotion: 'no-preference' }) }
}

// A mounted slider can change its inline axis without a resize or input event.
async function checkSliderDirection(page) {
  const root = page.locator('[data-component=glass-slider] .dk-range')
  const input = root.getByRole('slider')
  const control = root.locator('.dk-slider-control')
  const rail = root.locator('.dk-slider-rail')
  await input.press('Home')
  await input.press('PageUp')
  const committed = await input.inputValue()
  const aligned = async dir => {
    await expect(input).toHaveCSS('direction', dir)
    await expect.poll(() => input.evaluate(node => {
      const box = node.parentElement.querySelector('.dk-slider-rail')
      const rail = box.getBoundingClientRect()
      const thumb = box.querySelector('.dk-slider-thumb').getBoundingClientRect()
      const fill = box.querySelector('.dk-slider-fill').getBoundingClientRect()
      const rtl = getComputedStyle(node).direction === 'rtl'
      const fraction = (node.valueAsNumber - Number(node.min)) / (Number(node.max) - Number(node.min))
      const center = rail.left + (rtl ? 1 - fraction : fraction) * rail.width
      return Math.max(Math.abs(thumb.left + thumb.width / 2 - center), Math.abs((rtl ? fill.left : fill.right) - center))
    })).toBeLessThan(1)
  }
  await root.evaluate(el => { el.dir = 'rtl' })
  await aligned('rtl')
  await root.scrollIntoViewIfNeeded()
  const box = await rail.boundingBox()
  await page.mouse.move(box.x + box.width * .42, box.y + box.height / 2)
  await page.mouse.down()
  try {
    await expect(control).toHaveClass(/is-scrubbing/)
    await root.evaluate(el => { el.style.direction = 'ltr' })
    await expect(control).not.toHaveClass(/is-scrubbing/)
    await aligned('ltr')
  } finally { await page.mouse.up() }
  await expect(input).toHaveValue(committed)
}

async function checkSelectionLayout(page) {
  const group = page.locator('[data-component="glass-segmented"] .dk-segments')
  await group.getByRole('radio', { name: '周' }).press('Home')
  await expect(group.getByRole('radio', { name: '日' })).toBeChecked()
  const pane = group.locator('.dk-selection-pane')
  await pane.evaluate(el => el.getAnimations().forEach(animation => animation.finish()))
  const rows = await group.evaluate(async el => {
    const host = el.parentElement
    const surface = el.querySelector('.dk-selection-pane')
    const day = el.querySelector('[aria-checked=true]')
    const result = []
    // Keep the same value and dimensions. Only the reading direction flips.
    host.lang = 'zh'
    for (const change of [
      () => { host.dir = 'rtl' },
      () => { host.style.direction = 'ltr' },
      () => { host.style.removeProperty('direction') },
      () => { host.dir = 'ltr' },
      () => {
        el.closest('.eu-lg-segmented-demo').classList.remove('eu-lg-segmented-demo')
        host.style.width = '180px'
        host.dir = 'rtl'
        const caption = day.querySelector('.eu-glass-segment-label')
        const title = 'WorkspacePreferencesForThisComputerAndAccount'
        if (caption) caption.dataset.euLabel = title
        const text = caption?.firstElementChild ?? day
        text.textContent = title
      },
    ]) {
      change()
      // Let resize observers run, then check the next frame without waiting
      // for a spurious selection animation to finish.
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const a = surface.getBoundingClientRect(), b = day.getBoundingClientRect()
      result.push({
        direction: getComputedStyle(el).direction,
        gap: Math.max(...['x', 'y', 'width', 'height'].map(k => Math.abs(a[k] - b[k]))),
        overflow: Math.max(el.scrollWidth - el.clientWidth, day.scrollWidth - day.clientWidth),
        checked: day.getAttribute('aria-checked'),
        moving: surface.getAnimations().some(a => ['transform', 'width', 'height'].includes(a.transitionProperty)),
      })
    }
    return result
  })
  expect(rows.map(x => x.direction)).toEqual(['rtl', 'ltr', 'rtl', 'ltr', 'rtl'])
  for (const row of rows) {
    expect(row.checked).toBe('true')
    expect(row.gap).toBeLessThanOrEqual(1)
    expect(row.overflow).toBeLessThanOrEqual(1)
    expect(row.moving).toBe(false)
  }
  // In RTL both the long first row and the short second row end at
  // the right edge. Seeking on the selection mutation also covers slow CI.
  const trace = await group.evaluateHandle(el => {
    const long = el.querySelector('button'), surface = el.querySelector('.dk-selection-pane')
    const before = [long.offsetWidth, long.offsetHeight, el.offsetHeight]
    const overflow = []
    const observer = new MutationObserver(() => {
      const moves = surface.getAnimations().filter(a => ['transform', 'width', 'height'].includes(a.transitionProperty))
      if (!moves.length) return
      for (const time of [40, 125, 180]) {
        moves.forEach(a => { a.pause(); a.currentTime = time })
        overflow.push(surface.getBoundingClientRect().right - el.getBoundingClientRect().right)
      }
    })
    observer.observe(el, { subtree: true, attributeFilter: ['aria-checked'] })
    return { before, overflow, observer }
  })
  try {
    const long = group.getByRole('radio', { name: 'WorkspacePreferencesForThisComputerAndAccount', exact: true })
    await long.press('ArrowLeft')
    await expect(group.getByRole('radio', { name: '周' })).toBeChecked()
    const { before, overflow } = await trace.evaluate(({ before, overflow }) => ({ before, overflow }))
    expect(overflow).toHaveLength(3)
    expect(Math.max(...overflow)).toBeLessThanOrEqual(1)
    expect(await long.evaluate(el => [el.offsetWidth, el.offsetHeight, el.parentElement.offsetHeight])).toEqual(before)
    return { rows, overflow }
  } finally {
    await trace.evaluate(({ observer }) => observer.disconnect())
    await trace.dispose()
    await pane.evaluate(el => el.getAnimations().forEach(a => a.finish()))
  }
}

// Exercise the bundled CSS. A language tag is not a reliable substitute for
// an explicit direction, especially inside a differently directed parent.
export async function checkInlineDirection(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1226, height: 920 } })
  const cases = [['zh', 'rtl'], ['ar', 'ltr']]
  const orient = (node, lang, dir) => node.evaluate((el, [lang, dir]) => {
    el.parentElement.lang = lang
    el.parentElement.dir = dir === 'rtl' ? 'ltr' : 'rtl'
    el.dir = dir
  }, [lang, dir])
  try {
    await page.goto(base + '?mode=dark#glass')
    const label = page.locator('[data-component=glass-switch] .eu-glass-switch').first()
    const input = label.getByRole('switch')
    const track = label.locator('.dk-switch')
    for (const [lang, dir] of cases) {
      await orient(label, lang, dir)
      await expect(track).toHaveCSS('direction', dir)
      for (const checked of [false, true]) {
        if (await input.isChecked() !== checked) await input.press('Space')
        await expect(input).toBeChecked({ checked })
        const end = checked !== (dir === 'rtl')
        await expect.poll(() => track.evaluate(el => {
          const rail = el.getBoundingClientRect()
          const lens = el.querySelector('.dk-thumb').getBoundingClientRect()
          return Math.round(lens.left + lens.width / 2 - rail.left)
        })).toBe(end ? 30 : 14)
      }
    }

    // Inspect the switch during reversal. Endpoints alone miss a lens that
    // starts a frame beyond the opposite end of the track.
    const positions = await track.evaluate(async el => {
      const host = el.closest('.eu-glass-switch'), samples = []
      for (const change of [
        () => { host.style.direction = 'ltr'; host.dir = 'rtl' },
        () => { host.style.removeProperty('direction') },
        () => { host.style.direction = 'ltr' },
      ]) {
        change()
        for (let frame = 0; frame < 4; frame++) {
          await new Promise(requestAnimationFrame)
          const lens = el.querySelector('.dk-thumb').getBoundingClientRect()
          samples.push(lens.left + lens.width / 2 - el.getBoundingClientRect().left)
        }
      }
      return samples
    })
    expect(Math.min(...positions)).toBeGreaterThan(13)
    expect(Math.max(...positions)).toBeLessThan(31)
    // A local direction may stay fixed even while an ancestor changes dir.
    expect(Math.round(positions[3])).toBe(30)
    expect(Math.round(positions[7])).toBe(14)
    expect(Math.round(positions[11])).toBe(30)
    await checkSliderDirection(page)
    await checkScaledSwitch(page, label)
    const selectionLayout = await checkSelectionLayout(page)
    await page.goto(base + '?sample&mode=dark#default')
    const group = page.getByRole('radiogroup', { name: '预览按钮状态' })
    const choices = group.getByRole('radio')
    await expect(choices).toHaveCount(3)
    let selections = 0
    for (const [lang, dir] of cases) {
      await orient(group, lang, dir)
      await expect(group).toHaveCSS('direction', dir)
      for (const i of [1, 2, 0]) {
        await choices.nth(i).click()
        await expect(choices.nth(i)).toHaveAttribute('aria-checked', 'true')
        await expect.poll(() => group.evaluate(group => {
          const plate = getComputedStyle(group, '::before')
          const dx = new DOMMatrixReadOnly(plate.transform).m41
          const expected = group.querySelector('[aria-checked=true]').getBoundingClientRect()
          const x = group.getBoundingClientRect().left + parseFloat(plate.left) + parseFloat(plate.width) / 2 + dx
          return Math.abs(x - expected.left - expected.width / 2)
        })).toBeLessThan(.5)
        selections++
      }
    }
    return { directions: cases.length, selections, selectionLayout }
  } finally { await page.close() }
}
