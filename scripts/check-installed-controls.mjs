// Called by check:consumer -- --browser before removing the isolated install.
// Keep the two stylesheets separate. Tailwind's reset can mask glass sizing bugs.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { chromium, expect } from '@playwright/test'

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.otf': 'font/otf', '.ttf': 'font/ttf', '.woff2': 'font/woff2' }
const origin = 'https://consumer.test'
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
try {
  for (const skin of ['default', 'glass']) {
    const dir = join(process.argv[2], 'dist-' + skin + '-check')
    const page = await browser.newPage({ viewport: { width: 320, height: 580 }, offline: true, locale: 'zh-CN' })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/*', route => {
      const { origin: host, pathname } = new URL(route.request().url())
      if (host !== origin || !/^\/(?:assets\/)?[\w.-]+$/.test(pathname)) {
        errors.push(route.request().url())
        return route.abort()
      }
      return route.fulfill({ body: readFileSync(join(dir, pathname)), contentType: types[extname(pathname)] })
    })
    await page.goto(origin + '/' + skin + '-check.html')
    const scroll = page.getByRole('region', { name: '记录' })
    await expect(scroll).toHaveAttribute('tabindex', '0')
    // Real keyboard focus, immediately followed by a key during rail entry.
    await page.keyboard.press('Tab')
    await expect(scroll).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await expect.poll(() => scroll.evaluate(el => el.scrollLeft)).toBeLessThan(-8)
    const rail = scroll.locator('..').locator('[data-orientation="horizontal"] .eu-scroll-thumb')
    await expect.poll(() => rail.evaluate(el => new DOMMatrix(getComputedStyle(el).transform).m41)).toBeLessThan(0)

    await page.keyboard.press('End')
    await expect.poll(() => scroll.evaluate(el => el.scrollTop + el.clientHeight >= el.scrollHeight - 1)).toBe(true)
    const button = name => page.getByRole('button', { name, exact: true })
    if (skin === 'glass') {
      await button('编辑').click()
      const dialog = page.getByRole('dialog', { name: '编辑' })
      const caption = dialog.getByRole('textbox', { name: '说明' })
      await caption.fill('保留这一行')
      await expect(caption).toHaveCSS('box-sizing', 'border-box')
      await expect(dialog).toHaveCSS('box-sizing', 'border-box')
      assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
      await page.getByRole('tab', { name: '照片' }).press('ArrowRight')
      await expect(page.getByRole('checkbox', { name: '全选' })).toHaveJSProperty('indeterminate', true)
      await page.getByRole('tab', { name: '视频' }).press('ArrowLeft')
      await expect(caption).toHaveValue('保留这一行')
      await button('完成').click()
      await expect(dialog).toHaveCount(0)
      await expect(button('编辑')).toBeFocused()
    }
    await button('同步').click()
    const latest = page.getByRole('dialog', { name: '已保存 3 项' })
    await expect(latest).toBeVisible()
    await latest.hover()
    await expect(page.locator('.eu-toast[data-behind] .eu-toast-content')).toBeHidden()
    await latest.getByRole('heading').click()
    await expect(page.locator('.eu-toast[data-behind] .eu-toast-content')).toBeVisible()
    const saved = page.getByRole('dialog', { name: '已同步' })
    await expect(saved).toBeVisible()
    await expect(saved).toHaveAccessibleDescription('已下载 3 张照片')
    // The gallery also loads the default reset. The glass package must work without it.
    const heading = saved.getByRole('heading', { name: '已同步' })
    await expect(heading).toHaveCSS('font-size', await saved.evaluate(el => getComputedStyle(el).fontSize))
    await expect(heading).toHaveCSS('margin', '0px')
    await expect(saved.getByText('已下载 3 张照片')).toHaveCSS('margin-bottom', '0px')
    assert.deepEqual(await saved.evaluate(el => Array.from(el.querySelectorAll('button'), b => b.offsetHeight)), [32, 32])
    await button('确认').click()
    await expect(page.locator('.eu-toast')).toHaveCount(0)
    // Base UI's assertive announcer is a sibling of the visible viewport.
    // Check Chromium's accessibility tree as well as the DOM while modal.
    await button('打开操作').click()
    await button('重试同步').click()
    const alert = page.getByRole('alert').filter({ hasText: '同步失败' })
    await expect(alert).toBeAttached()
    assert(await alert.evaluate(el => !el.closest('[inert], [aria-hidden=true]')))
    const cdp = await page.context().newCDPSession(page)
    await expect.poll(async () => {
      const { nodes } = await cdp.send('Accessibility.getFullAXTree')
      return nodes.some(n => !n.ignored && n.role.value === 'alert') &&
        nodes.some(n => !n.ignored && n.name?.value === '同步失败')
    }).toBe(true)
    await cdp.detach()
    await page.keyboard.press('F6')
    await page.keyboard.press('Tab')
    await expect(page.getByRole('alertdialog', { name: '同步失败' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(page.locator('.eu-toast')).toHaveCount(0)
    await expect(button('重试同步')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(button('打开操作')).toBeFocused()
    // The counter shares only the label row. Keep the native editing area
    // and both messages full width, including a hint before the default input.
    const summary = page.getByRole('textbox', { name: '摘要' })
    await expect(summary).toHaveAttribute('aria-invalid', 'true')
    const field = summary.locator('../..')
    // A validation message can wrap its text and icon in multiple spans.
    // Check the grid item, not the innermost span containing the text.
    const children = field.locator(':scope > *')
    for (const dir of ['ltr', 'rtl']) {
      await field.evaluate((el, dir) => { el.dir = dir }, dir)
      for (const item of [summary.locator('..'), children.filter({ hasText: '简短说明' }), children.filter({ hasText: '请输入摘要' })]) {
        await expect(item).toHaveCSS('grid-column-start', '1')
        await expect(item).toHaveCSS('grid-column-end', '-1')
      }
      assert(await field.evaluate((el, dir) => {
        const meter = el.querySelector('.eu-textarea-meter').getBoundingClientRect()
        const label = el.querySelector('label').getBoundingClientRect()
        const frame = el.querySelector('.eu-textarea-frame').getBoundingClientRect()
        const edge = dir === 'ltr' ? 'right' : 'left'
        return Math.abs(label.y + label.height / 2 - meter.y - meter.height / 2) < 1 &&
          Math.abs(frame.width - el.clientWidth) < 1 && Math.abs(meter[edge] - frame[edge]) < 1
      }, dir), skin + ' ' + dir + ' label and counter must align above a full-width textarea')
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    }
    assert.deepEqual(errors, [])
    await page.close()
    console.log('PASS installed ' + skin + ' controls in Chromium ' + browser.version())
  }
} finally { await browser.close() }
