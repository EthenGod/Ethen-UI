import { expect } from '@playwright/test'

// Hold only the shell so even a slow browser can reuse the same portal
// after its contents have finished moving. Descendants keep their normal timing.
export const holdExit = popup => popup.evaluate(async el => {
  await Promise.allSettled(el.getAnimations().map(a => a.finished))
  el.dataset.resuming = ''
  el.style.setProperty('animation-duration', '5s', 'important')
  el.style.setProperty('transition-duration', '5s', 'important')
})

export async function resumePopup(popup, opener) {
  await expect(popup).toHaveAttribute('data-exiting')
  await opener.click()
  await expect(popup).toHaveAttribute('data-resuming')
  await expect(popup).not.toHaveAttribute('data-exiting')
  await popup.evaluate(el => {
    delete el.dataset.resuming
    el.style.removeProperty('animation-duration')
    el.style.removeProperty('transition-duration')
  })
}
