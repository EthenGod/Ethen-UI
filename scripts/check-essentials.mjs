import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { settledFrame } from './design-screenshot.mjs'

// Exercise the public gallery, including the shared portal when both stylesheets load.
export async function checkEssentials(browser, base, skin, touch = false) {
  const glass = skin === 'glass'
  const page = await browser.newPage({ viewport: touch ? { width: 320, height: 640 } : { width: 1189, height: 950 },
    hasTouch: touch, reducedMotion: touch ? 'reduce' : 'no-preference' })
  page.setDefaultTimeout(6500)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const card = name => page.locator('[data-component="' + (glass ? 'glass-' : '') + name + '"]')
  const press = el => touch ? el.tap() : el.click()
  const center = el => el.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const button = (scope, name) => scope.getByRole('button', { name, exact: true })
  async function withinViewport(el) {
    const box = await el.boundingBox()
    const { width, height } = page.viewportSize()
    assert(box && box.x >= -1 && box.y >= -1 && box.x + box.width <= width + 1 &&
      box.y + box.height <= height + 1, JSON.stringify(box))
  }
  try {
    await page.goto(base + '?mode=' + (touch ? 'light' : 'dark') + '#' + skin, { timeout: 20000 })
    const field = card('notes').getByRole('textbox', { name: '照片说明' })
    await field.waitFor()
    await page.evaluate(() => document.fonts.ready)
    await center(field)
    await expect(field).toHaveAttribute('maxlength', '80')
    await expect(field).toHaveAccessibleDescription('还可输入 63 个字')
    await expect(card('notes').locator('.eu-textarea-meter > span[aria-hidden]')).toHaveText('63')
    await field.fill('岸'.repeat(81))
    await expect(field).toHaveValue('岸'.repeat(80))
    await expect(field).toHaveAccessibleDescription('还可输入 0 个字')
    await field.fill('海岸\n退潮')
    await expect(field).toHaveValue('海岸\n退潮')
    await expect(field).toHaveAccessibleDescription('还可输入 75 个字')
    const check = card('notes').getByRole('checkbox', { name: '分享时附上说明' })
    await expect(check).toBeChecked()
    const square = card('notes').locator(glass ? '.eu-row-check' : '.checkbox__control')
    const label = await card('notes').getByText('分享时附上说明').boundingBox()
    const box = await square.boundingBox()
    assert.equal(box.width, 24)
    assert.equal(box.height, 24)
    const clickAt = (x, y) => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y)
    await clickAt(label.x + 5, label.y + label.height / 2)
    await expect(check).toBeChecked()
    await clickAt(box.x - 4, box.y + box.height / 2)
    await expect(check).toBeChecked()
    await clickAt(box.x + box.width / 2, box.y + box.height / 2)
    await expect(check).not.toBeChecked()
    await field.focus()
    await page.keyboard.press('Tab')
    await expect(check).toBeFocused()
    await page.keyboard.press('Space')
    await expect(check).toBeChecked()
    await expect(field).toHaveValue('海岸\n退潮')

    const tabs = card('tabs')
    const current = tabs.getByRole('tab', { name: '最近' })
    const browse = tabs.getByRole('tab', { name: '浏览' })
    await center(current)
    if (touch) await press(browse)
    else await current.press('ArrowRight')
    await expect(browse).toHaveAttribute('aria-selected', 'true')
    const panel = tabs.getByRole('tabpanel', { name: '浏览' })
    await expect(panel).toContainText('颜色与间距')
    await expect(browse).toHaveAttribute('aria-controls', await panel.getAttribute('id'))
    await page.keyboard.press('Tab')
    await expect(panel).toBeFocused()
    await expect(panel).toHaveCSS('outline-style', 'solid')
    if (glass) {
      const trigger = button(card('popover'), '编辑说明')
      const editor = page.getByRole('dialog', { name: '编辑照片说明' })
      const input = editor.getByRole('textbox', { name: '照片说明' })
      await center(trigger)
      await press(trigger)
      // Leave the mobile keyboard closed until the field is requested.
      await expect(editor).toBeFocused()
      await withinViewport(editor)
      await page.keyboard.press('Tab')
      await expect(input).toBeFocused()
      await input.fill('放弃')
      await page.keyboard.press('Escape')
      await expect(editor).toHaveCount(0)
      await expect(trigger).toBeFocused()
      await press(trigger)
      await expect(input).toHaveValue('灯塔下的海岸')
      await input.fill('')
      await press(button(editor, '保存说明'))
      await expect(input).toBeFocused()
      assert(await input.evaluate(el => el.validity.valueMissing))
      await input.fill('堤岸和白帆')
      await press(button(editor, '保存说明'))
      await expect(editor).toHaveCount(0)
      await expect(card('popover').getByText('堤岸和白帆')).toBeVisible()
      await expect(trigger).toBeFocused()
    }

    // The default tab list finishes scrolling its selected tab after the
    // transition. Let it finish before jumping directly past the other cards.
    if (!glass && !touch) await settledFrame(page)
    const region = card('scroll').getByRole('region', { name: '最近影集' })
    await center(region)
    await expect(region).toHaveAttribute('tabindex', '0')
    await expect(region.locator('li').first()).toHaveCSS('border-bottom-width', '0px')
    await region.focus()
    await expect(region).toBeInViewport({ ratio: .95 })
    const before = await page.evaluate(() => scrollY)
    await region.press('End')
    await expect.poll(() => region.evaluate(el => el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 1)).toBe(true)
    await region.press('Home')
    await expect.poll(() => region.evaluate(el => el.scrollTop)).toBe(0)
    assert.equal(await page.evaluate(() => scrollY), before)

    const trigger = button(card('toast'), '归档影集')
    const dialog = page.getByRole('alertdialog', { name: '归档「海岸」？' })
    await center(trigger)
    await press(trigger)
    await expect(dialog).toHaveAccessibleDescription('影集将移出最近列表，照片仍会保留。')
    await expect(button(dialog, '取消')).toBeFocused()
    await withinViewport(dialog)
    // Measure the visible face, excluding the close button's transparent hit padding.
    await expect.poll(() => dialog.evaluate(el => {
      const root = el.closest('.dk-dialog,.modal__dialog').getBoundingClientRect()
      const close = el.querySelector('.dk-dialog-header button svg, .close-button').getBoundingClientRect()
      const heading = el.querySelector('h2,h3,[slot=title],.modal__heading').getBoundingClientRect()
      const primary = Array.from(el.querySelectorAll('button')).at(-1).getBoundingClientRect()
      const pad = close.width === 44 ? 8 : 0
      const insets = [close.top - root.top + pad, root.right - close.right + pad,
        heading.left - root.left, root.right - primary.right, root.bottom - primary.bottom]
      return Math.max(...insets) - Math.min(...insets)
    })).toBeLessThanOrEqual(1)
    if (touch) await page.touchscreen.tap(3, 3)
    else await page.mouse.click(3, 3)
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(trigger).toBeFocused()
    await expect(page.locator('.eu-toast')).toHaveCount(0)
    await press(trigger)
    await press(button(dialog, '归档'))
    await expect(dialog).toHaveCount(0)
    const undo = button(page, '撤销')
    const toast = page.getByRole('dialog', { name: '已归档「海岸」' })
    const target = page.getByRole('region', { name: '通知' })
    await expect(toast).toBeVisible()
    await expect(button(card('toast'), '恢复影集')).toBeFocused()
    await expect(target).toHaveAttribute('aria-live', 'polite')
    await expect(toast.locator('.eu-toast-content')).toHaveCSS('opacity', '1')
    await withinViewport(toast)
    assert.deepEqual(await toast.evaluate(el => Array.from(el.querySelectorAll('button'), button => button.offsetHeight)), [32, 32])
    const appearance = await toast.evaluate(el => {
      const surface = el.querySelector('.eu-toast-surface')
      const material = CSS.supports('backdrop-filter: blur(1px)') &&
        matchMedia('screen and (forced-colors: none) and (not (prefers-contrast: more)) and (not (prefers-reduced-transparency: reduce))').matches
      return {
        background: getComputedStyle(el).backgroundColor,
        panel: surface && getComputedStyle(surface).backgroundColor,
        opacity: surface && getComputedStyle(surface).opacity,
        lens: getComputedStyle(surface ?? el, '::before').backdropFilter,
        material, animating: el.getAnimations().length,
      }
    })
    assert.equal(appearance.background === 'rgba(0, 0, 0, 0)', glass, JSON.stringify(appearance))
    assert.equal(appearance.lens !== 'none', glass && appearance.material, JSON.stringify(appearance))
    if (glass) {
      assert.equal(appearance.opacity, '1', JSON.stringify(appearance))
      if (!appearance.material) assert.match(appearance.panel, /^rgb\(/, 'Opaque fallback for glass without a lens')
    }
    if (touch) {
      assert.equal(appearance.animating, 0)
      await press(undo)
    } else {
      await page.keyboard.press('F6')
      await expect(target).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(toast).toBeFocused()
      await page.keyboard.press('Tab')
      await expect(undo).toBeFocused()
      await page.keyboard.press('Enter')
    }
    await expect(trigger).toBeVisible()
    const restored = page.getByRole('dialog', { name: '已恢复「海岸」' })
    await expect(restored).toBeVisible()
    await expect(page.locator('.eu-toast')).toHaveCount(1)
    if (touch) await press(button(restored, '关闭通知'))
    else {
      await page.keyboard.press('F6')
      if (glass) {
        await expect(restored.locator('.eu-toast-content')).toHaveCSS('opacity', '1')
        await restored.evaluate(el => {
          // Sample the real exit before the library removes the message.
          const observer = new MutationObserver(() => {
            if (!el.hasAttribute('data-ending-style')) return
            observer.disconnect()
            const animation = el.getAnimations().find(a => a.transitionProperty === '--eu-glass-popup-strength')
            if (!animation) return
            animation.currentTime = animation.effect.getTiming().duration / 2
            const surface = el.querySelector('.eu-toast-surface')
            const filter = getComputedStyle(surface, '::before').backdropFilter
            window.toastExit = {
              root: getComputedStyle(el).opacity,
              surface: getComputedStyle(surface).opacity,
              content: Number(getComputedStyle(el.querySelector('.eu-toast-content')).opacity),
              lens: Number(filter.match(/opacity\(([\d.]+)\)/)?.[1]),
            }
          })
          observer.observe(el, { attributes: true, attributeFilter: ['data-ending-style'] })
        })
      }
      await page.keyboard.press('Escape')
      await expect(trigger).toBeFocused()
      if (glass) {
        const exit = await page.evaluate(() => window.toastExit)
        assert(exit && exit.root === '1' && exit.content > 0 && exit.content < 1, JSON.stringify(exit))
        if (appearance.material) {
          assert.equal(exit.surface, '1')
          assert(Math.abs(exit.content - exit.lens) < .01, JSON.stringify(exit))
        } else {
          assert(Math.abs(exit.content - Number(exit.surface)) < .01, JSON.stringify(exit))
        }
      }
    }
    await expect(page.locator('.eu-toast')).toHaveCount(0)
    const example = card('toast')
    await center(example)
    await press(button(example, '收藏影集'))
    await press(button(example, '置顶影集'))
    const older = target.locator('[data-behind] .eu-toast-content')
    const front = target.locator('.eu-toast').first()
    await expect(older).toHaveCSS('visibility', 'hidden')
    if (touch) await front.tap()
    else await front.hover()
    await expect(older).toBeVisible()
    await expect(older).toContainText('已收藏「山野」')
    await withinViewport(older)
    if (!touch) {
      await expect.poll(() => front.evaluate(el => el.getBoundingClientRect().width / el.offsetWidth)).toBeGreaterThan(1.01)
      await older.hover()
      await expect(older).toBeVisible()
      await page.mouse.move(2, 2)
      await expect(older).toHaveCSS('visibility', 'hidden')
      await page.keyboard.press('F6')
      await expect(older).toBeVisible()
    }
    await press(button(front, '关闭通知'))
    await expect(target.locator('.eu-toast')).toHaveCount(1)
    // Open the log with one message still live, including on narrow glass screens.
    const logButton = button(example, '通知记录 · 4')
    await press(logButton)
    const history = page.getByRole('dialog', { name: '通知记录' })
    await expect(page.locator('.eu-toast')).toHaveCount(0)
    await expect(history.getByRole('listitem')).toHaveCount(4)
    await expect(history.getByRole('listitem').first()).toContainText('已置顶「林间」')
    await expect(history.getByRole('listitem').last()).toContainText('已归档「海岸」')
    await expect(button(history, '撤销')).toHaveCount(0)
    await withinViewport(history)
    await page.keyboard.press('Escape')
    await expect(history).toHaveCount(0)
    await expect(logButton).toBeFocused()
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    assert.deepEqual(errors, [])
    return { skin, touch, notes: true, tabs: true, edit: glass, scroll: true, confirm: true, undo: true, stack: true, history: true }
  } finally { await page.close() }
}
