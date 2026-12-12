import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

// Hold a real CSS transition on its first frame. A slow CI run must still
// press Tab *during* the close and switch preferences during the reveal.
async function start(panel, trigger) {
  await panel.evaluate(el => {
    el.addEventListener('transitionrun', function hold(event) {
      if (event.target !== el || event.propertyName !== 'height') return
      el.removeEventListener('transitionrun', hold)
      const motion = el.getAnimations().find(a => a.transitionProperty === 'height')
      motion?.pause()
    })
  })
  await trigger.press('Enter')
  await expect.poll(() => panel.evaluate(el => el.getAnimations().some(a =>
    a.transitionProperty === 'height' && a.playState === 'paused'))).toBe(true)
}

export async function checkAccordionExit(page, origin) {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(new URL('./review/?case=controls&accordion', origin).href)
  const first = page.getByRole('button', { name: '团队与共享', exact: true })
  const second = page.getByRole('button', { name: '文件夹权限', exact: true })
  const panel = page.locator('[data-slot="accordion-panel"]').first()
  const field = page.getByRole('textbox', { name: '影集名称' })
  try {
    await field.fill('南京')
    await start(panel, first)
    await expect(panel).toHaveAttribute('aria-hidden', 'true')
    await page.keyboard.press('Tab')
    await expect(second).toBeFocused()
    await panel.evaluate(el => el.getAnimations().forEach(a => a.finish()))
    await expect(panel).toHaveAttribute('hidden', 'until-found')
    await expect(panel).not.toHaveAttribute('inert')

    // A tab switch hides the parent midway through the transition.
    // Reopening this page must not leave a fixed height or a dead field.
    for (const expanding of [true, false]) {
      await start(panel, first)
      await panel.evaluate(el => { el.closest('.accordion').hidden = true })
      await expect(panel).toBeHidden()
      if (expanding) {
        await expect.poll(() => panel.evaluate(el => el.style.getPropertyValue('--disclosure-panel-height'))).toBe('auto')
      } else {
        await expect(panel).toHaveAttribute('hidden', 'until-found')
        await expect(panel).not.toHaveAttribute('inert')
      }
      await panel.evaluate(el => { el.closest('.accordion').hidden = false })
      await expect(first).toBeVisible()
    }
    await start(panel, first)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect.poll(() => panel.evaluate(el => el.style.getPropertyValue('--disclosure-panel-height'))).toBe('auto')
    await expect(field).toHaveValue('南京')
    await field.focus()
    await page.getByRole('button', { name: '全部收起' }).evaluate(el => el.click())
    await expect(first).toBeFocused()
    await expect(panel).toHaveAttribute('hidden', 'until-found')
    assert(!await panel.evaluate(el => el.inert))
    await panel.evaluate(el => el.dispatchEvent(new Event('beforematch', { bubbles: true })))
    await expect(first).toHaveAttribute('aria-expanded', 'true')
    await expect(field).toHaveValue('南京')
  } finally {
    await page.emulateMedia({ reducedMotion: null })
  }
}
