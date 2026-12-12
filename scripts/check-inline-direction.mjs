import { expect } from '@playwright/test'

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
    return { directions: cases.length, selections }
  } finally { await page.close() }
}
