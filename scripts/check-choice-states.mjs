import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

async function checkTabStrip(panel) {
  const tabs = panel.getByRole('tab')
  const view = panel.locator('.tabs__list-container__scroller')
  await tabs.last().hover()
  await expect(tabs.last()).toHaveCSS('opacity', '1')
  await tabs.first().press('End')
  await expect(tabs.last()).toHaveAttribute('aria-selected', 'true')
  // Keep the copied example intact. Only change the consumer's grid and text size.
  await panel.evaluate(el => {
    const host = el.querySelector('.tabs').parentElement
    Object.assign(host.style, { display: 'grid', width: '155px' })
    document.documentElement.style.fontSize = '23px'
  })
  await expect.poll(() => view.evaluate(el =>
    el.clientWidth <= 155 && el.scrollWidth > el.clientWidth &&
    Math.abs(el.scrollWidth - el.clientWidth - el.scrollLeft) <= 1
  )).toBe(true)
  await tabs.last().press('Home')
  await expect(tabs.first()).toBeFocused()
  await expect.poll(() => view.evaluate(el => el.scrollLeft)).toBe(0)
  const next = panel.locator('.tabs__list-container__scroll-next')
  await expect(next).toBeVisible()
  const moved = await next.evaluate(button => {
    const strip = button.parentElement.querySelector('.tabs__list-container__scroller')
    const x = strip.scrollLeft
    button.click()
    return strip.scrollLeft - x
  })
  assert(moved > 1, 'Reduced motion must move the strip in the click, without smooth scrolling')
}

async function checkManualTabs(page, origin) {
  await page.emulateMedia({ forcedColors: 'none', reducedMotion: 'no-preference' })
  await page.goto(new URL('./review/?case=controls&tabs', origin).href)
  const list = page.getByRole('tablist', { name: '文件夹' })
  const tabs = list.getByRole('tab')
  await tabs.first().press('End')
  await expect(tabs.last()).toBeFocused()
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true')
  await expect(tabs.last()).toHaveCSS('outline-style', 'solid')
  await expect(tabs.last()).toBeInViewport({ ratio: .99 })
  // Check the first frame, even when the runner resumes after the transition.
  const sample = await list.evaluateHandle(el => {
    const frame = {}
    const change = new MutationObserver(() => {
      change.disconnect()
      requestAnimationFrame(() => {
        const marker = el.querySelector('[aria-selected="true"] .tabs__indicator')?.getBoundingClientRect()
        const view = el.parentElement.getBoundingClientRect()
        frame.visible = !!marker && marker.right > view.left && marker.left < view.right
      })
    })
    change.observe(el, { subtree: true, attributeFilter: ['aria-selected'] })
    return frame
  })
  await page.keyboard.press('Space')
  await expect(page.getByRole('tabpanel')).toHaveText('已归档的项目')
  await expect.poll(() => sample.evaluate(frame => frame.visible)).toBe(true)
  await sample.dispose()
  await page.keyboard.press('Home')
  await expect(tabs.first()).toBeFocused()
  await expect(tabs.last()).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('.tabs__list-container__scroll-prev')).toBeHidden()
}

// Exercise the same programs copied from the gallery, plus the radio group
// in the controls fixture. Check actual paint on the labelled controls.
export async function checkChoiceStates(page, origin) {
  const rows = []
  const open = async (id, mode) => {
    await page.goto(new URL('./review/?case=' + id + '&mode=' + mode, origin).href)
    const panel = page.locator('[data-review-case]')
    await expect(panel).toHaveAttribute('data-review-case', id)
    await page.keyboard.press('Tab')
    return panel
  }
  const ring = async node => {
    await expect(node).toHaveCSS('outline-style', 'solid')
    await expect(node).toHaveCSS('outline-width', '2px')
  }
  try {
    for (const [mode, forced] of [['light', false], ['dark', false], ['light', true], ['dark', true]]) {
      await page.emulateMedia({ colorScheme: mode, forcedColors: forced ? 'active' : 'none', reducedMotion: 'reduce' })
      const selection = await open('default-selection', mode)
      const toggle = selection.getByRole('switch')
      const track = selection.locator('.switch__control')
      await selection.evaluate(() => { document.documentElement.style.fontSize = '22px' })
      const colors = []
      for (const checked of [false, true]) {
        await toggle.press('Space')
        await expect(toggle).toBeChecked({ checked })
        await ring(track)
        const state = await track.evaluate((el, checked) => {
          const thumb = el.querySelector('.switch__thumb')
          const box = el.getBoundingClientRect(), dot = thumb.getBoundingClientRect()
          return { gap: checked ? box.right - dot.right : dot.left - box.left,
            track: getComputedStyle(el).backgroundColor, thumb: getComputedStyle(thumb).backgroundColor }
        }, checked)
        assert(Math.abs(state.gap - 2) < .1, JSON.stringify(state))
        assert.notEqual(state.track, state.thumb)
        colors.push(state)
      }
      assert.notEqual(colors[0].track, colors[1].track)

      const controls = await open('controls', mode)
      await controls.getByRole('radio', { name: '原图' }).press('ArrowDown')
      await expect(controls.getByRole('radio', { name: '预览' })).toBeChecked()
      const selected = controls.locator('.radio[data-selected] .radio__control')
      await ring(selected)
      const geometry = el => [
        el.getBoundingClientRect().width,
        getComputedStyle(el.querySelector('.radio__indicator'), '::before').scale,
      ]
      const resting = await selected.evaluate(geometry)
      await page.keyboard.down('Space')
      try {
        await expect(controls.locator('.radio[data-selected] .radio__content')).toHaveAttribute('data-pressed', 'true')
        assert.deepEqual(await selected.evaluate(geometry), resting)
      } finally {
        await page.keyboard.up('Space')
      }
      const radio = await selected.evaluate(el => ({
        fill: getComputedStyle(el).backgroundColor,
        dot: getComputedStyle(el.querySelector('.radio__indicator'), '::before').backgroundColor,
      }))
      assert.notEqual(radio.fill, radio.dot)
      const watermark = controls.getByRole('checkbox', { name: '水印' })
      await watermark.press('Space')
      await expect(watermark).toBeChecked()
      const mark = controls.locator('.checkbox').filter({ hasText: '水印' }).locator('[data-slot="checkbox-default-indicator--checkmark"]')
      await expect(mark).toHaveCSS('transition-delay', '0s')
      if (!forced) await checkTabStrip(await open('default-tabs', mode))
      if (forced) {
        const tabs = await open('default-tabs', mode)
        await tabs.getByRole('tab', { name: '最近' }).press('ArrowRight')
        const active = tabs.getByRole('tab', { name: '浏览' })
        await expect(active).toHaveAttribute('aria-selected', 'true')
        await ring(active)
        // An outside HighlightText outline would be invisible against Canvas.
        const paint = await active.evaluate(el => {
          const css = getComputedStyle(el)
          return [css.backgroundColor, css.color, css.outlineColor, parseFloat(css.outlineOffset)]
        })
        assert.deepEqual(paint.slice(0, 3), [colors[1].track, colors[1].thumb, colors[1].thumb])
        assert(paint[3] <= -2)

        const glass = await open('glass-glass-segmented', mode)
        const group = glass.locator('[data-dk-selection-ready]')
        const pane = group.locator('.dk-selection-pane')
        await group.getByRole('radio').first().press('End')
        const button = group.locator('button:focus')
        await expect(button).toBeChecked()
        await expect(pane).toHaveCSS('background-color', colors[1].track)
        // The same GlassSelection also follows aria-selected in a custom group.
        // A Canvas text backplate can hide HighlightText even when its RGB is correct.
        for (const attribute of ['aria-checked', 'aria-selected']) {
          if (attribute === 'aria-selected') {
            await group.evaluate(el => {
              el.className = 'dk-tab-list'
              el.setAttribute('role', 'tablist')
              for (const tab of el.querySelectorAll('button')) {
                tab.setAttribute('role', 'tab')
                tab.setAttribute('aria-selected', tab.getAttribute('aria-checked'))
                tab.removeAttribute('aria-checked')
              }
            })
          }
          await expect(button).toHaveAttribute(attribute, 'true')
          await expect(button).toHaveCSS('forced-color-adjust', 'none')
          await expect(button).toHaveCSS('color', colors[1].thumb)
          await expect(button).toHaveCSS('outline-color', colors[1].thumb)
          await expect(pane).toHaveCSS('transition-duration', '0s')
        }
      }
      rows.push({ mode, forced, colors, radio })
    }
    await checkManualTabs(page, origin)
    return rows
  } finally {
    await page.emulateMedia({ colorScheme: null, forcedColors: null, reducedMotion: null })
  }
}
