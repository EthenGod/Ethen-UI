import { expect } from '@playwright/test'
import { sampleAnimation } from './browser-animation-sampling.mjs'

const overlays = [
  ['default-modal', '打开弹窗', '.modal__container'],
  ['controls&drawer=left', '打开抽屉', '.drawer__backdrop'],
  ['default-select', /远山蓝/, '.select__popover'],
  ['default-popover', '点开浮层', '.popover'],
  ['default-menu', '更多', '.eu-collection-popup'],
  ['default-dates', /日历/, '.eu-collection-popup'],
  ['glass-glass-menu', '更多', '.eu-collection-popup'],
  ['glass-glass-dates', /日历/, '.eu-collection-popup'],
  ['glass-glass-dialog', '新建项目', '.dk-dialog'],
  ['glass-glass-sheet', '打开偏好', '.dk-dialog'],
]

export async function checkMotionChange(page, origin) {
  try {
    for (const [id, name, surface] of overlays) {
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await page.goto(new URL('./review/?case=' + id, origin).href)
      const trigger = page.locator('[data-review-case]').getByRole('button', { name, exact: true })
      const panel = page.locator(surface)
      await trigger.press('Enter')
      await expect(panel).toBeVisible()
      await expect.poll(() => panel.evaluate(node =>
        !node.hasAttribute('data-entering') && !node.getAnimations().length)).toBe(true)

      // Stop the compositor clock only after the overlay is fully open.
      // The change in preference must complete a real exit on its own.
      await sampleAnimation(page, async () => {
        await page.keyboard.press('Escape')
        await expect(panel).toHaveAttribute('data-exiting', 'true')
        await expect.poll(() => panel.evaluate(node =>
          node.getAnimations().some(animation => animation.playState === 'running'))).toBe(true)
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await expect(panel).toHaveCount(0)
        await expect(trigger).toBeFocused()
      }, 0)
    }
  } finally {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
  }
}
