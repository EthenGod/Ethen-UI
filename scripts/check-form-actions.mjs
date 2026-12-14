import { expect } from '@playwright/test'

// Native reset actions can outlive the press handlers on a focusable
// pending button. Check the draft itself as well as event delivery.
export async function checkFormActions(page, origin) {
  for (const suffix of ['', '&glass']) {
    await page.goto(new URL('./review/?case=controls&actions' + suffix, origin).href)
    const draft = page.getByRole('textbox', { name: '草稿' })
    const busy = page.getByRole('checkbox', { name: '同步中' })
    const reset = page.getByRole('button', { name: '重置' })
    const submit = page.getByRole('button', { name: '提交' })
    const events = page.locator('output')

    await draft.fill('未保存')
    await reset.focus()
    await page.keyboard.down('Space')
    await busy.evaluate(el => el.click())
    await expect(reset).toHaveAttribute('data-pending', 'true')
    await page.keyboard.up('Space')
    await expect(reset).toBeFocused()
    for (const button of [reset, submit]) {
      await button.focus()
      await page.keyboard.press('Enter')
      await page.keyboard.press('Space')
      await button.evaluate(el => el.click())
    }
    await expect(events).toHaveText('')
    await expect(draft).toHaveValue('未保存')

    await busy.uncheck()
    await reset.click()
    await expect(draft).toHaveValue('初稿')
    await expect(events).toHaveText('pressA clickA resetA')
    await submit.focus()
    await page.keyboard.down('Space')
    await page.getByRole('checkbox', { name: '下一本相册' }).evaluate(el => el.click())
    await page.keyboard.up('Space')
    await expect(submit).toBeFocused()
    // Space releases both the React Aria keyboard press and a native
    // button click. The form and each handler should run only once.
    await expect(events).toHaveText('pressA clickA resetA pressB clickB submitB')
    await draft.fill('草稿二')
    await reset.focus()
    await page.keyboard.press('Space')
    await expect(draft).toHaveValue('初稿')
    await expect(events).toHaveText('pressA clickA resetA pressB clickB submitB pressB clickB resetB')
  }
}
