import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

// Exercise real hits on links, radios and React Aria buttons. Returning over the
// original child before release catches controls that still turn a drag into a click.
export async function checkHeaderChildren(browser, baseUrl, { touch, reduced }) {
  const context = await browser.newContext({
    viewport: { width: 1027, height: 1200 }, hasTouch: touch, isMobile: touch,
    reducedMotion: reduced && touch ? 'reduce' : 'no-preference',
  })
  try {
    const page = await context.newPage()
    const preference = reduced && !touch ? '&motion=reduced' : ''
    await page.goto(baseUrl + '?mode=light' + preference + '#glass')
    const header = page.locator('.eu-suite-header')
    await header.locator('.eu-suite-material-layer').waitFor()
    const lights = page.locator('.eu-suite-glass .dk-light-overlay')
    if (reduced) await expect(lights).toHaveCount(0)
    else await lights.first().waitFor({ state: 'attached' })
    const brand = header.getByRole('link', { name: 'Ethen UI 首页' })
    const standard = header.getByRole('radio', { name: '默认风格' })
    const glass = header.getByRole('radio', { name: '液态玻璃' })
    const guide = header.getByRole('button', { name: '接入项目' })
    const mode = header.getByRole('button', { name: /切换[浅深]色模式/ })
    const source = header.getByRole('link', { name: '打开 GitHub 仓库' })
    const controls = [brand, standard, glass]
    const cdp = touch ? await context.newCDPSession(page) : null
    const contact = (type, point) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] })
    const down = async point => {
      if (touch) return contact('touchStart', point)
      await page.mouse.move(point.x, point.y)
      await page.mouse.down()
    }
    const move = point => touch ? contact('touchMove', point) : page.mouse.move(point.x, point.y, { steps: 3 })
    const release = () => touch ? contact('touchEnd') : page.mouse.up()
    const activate = target => touch ? target.tap() : target.click()
    const centers = control => control.evaluate(pressed => {
      const header = pressed.closest('.eu-suite-header')
      const pane = header.querySelector('.dk-selection-pane')
      return [header, header.querySelector('.eu-suite-material-layer'), header.querySelector('.dk-segments'),
        pane, ...header.querySelectorAll('a[href],button')].map(el => {
        const r = el.getBoundingClientRect()
        return {
          x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height,
          grabbed: el === pressed,
          mirrorsGrab: el === pane && pressed.matches('[aria-checked=true]'),
        }
      })
    })
    const trips = []
    await header.evaluate(node => {
      node.dataset.clicks = '0'
      node.addEventListener('click', e => {
        if (e.target.closest('a,button')) node.dataset.clicks = String(Number(node.dataset.clicks) + 1)
      })
    })
    for (const control of controls) {
      const origin = await control.evaluate(el => {
        const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2
        if (document.elementFromPoint(x, y)?.closest('a,button') !== el) throw Error('Header child is not the hit target')
        return { x, y }
      })
      const idle = await centers(control)
      const childIndex = idle.findIndex(point => point.grabbed)
      const direction = origin.x < 500 ? 1 : -1
      await down(origin)
      if (!reduced) {
        await expect(header).toHaveAttribute('data-dk-glass-contact', '')
        await expect(control).toHaveAttribute('data-dk-glass-contact', '')
      }
      await move({ x: origin.x + direction * 38, y: origin.y })
      if (!reduced) await expect.poll(async () => {
        const [frame] = await centers(control)
        return (frame.x - idle[0].x) * direction
      }).toBeGreaterThan(.5)
      const horizontal = await centers(control)
      const outside = { x: origin.x + direction * 84, y: 145 }
      await move(outside)
      // Touch moves may reach the compositor before the document receives the final coordinates.
      if (!reduced) await expect.poll(async () => {
        const [frame] = await centers(control)
        return frame.y - idle[0].y
      }, { message: 'The frame must follow the pointer below its original bounds' }).toBeGreaterThan(1)
      const pulled = await centers(control)
      let childDx = 0, childDy = 0
      const dx = pulled[0].x - idle[0].x, dy = pulled[0].y - idle[0].y
      if (reduced) {
        await expect(header).not.toHaveAttribute('data-dk-glass-motion', '')
        await expect(header.locator('[data-dk-glass-motion]')).toHaveCount(0)
        for (const [i, p] of pulled.entries()) {
          assert(Math.abs(p.x - idle[i].x) < .1 && Math.abs(p.y - idle[i].y) < .1)
          assert(Math.abs(p.w - idle[i].w) < .1 && Math.abs(p.h - idle[i].h) < .1)
        }
      } else {
        await expect(header).toHaveAttribute('data-dk-glass-dragging', '')
        assert(dx * direction > 1 && dy > 1, `A drag on ${await control.textContent() || await control.getAttribute('aria-label')} moved the frame by ${dx},${dy}`)
        const sx = pulled[0].w / idle[0].w, sy = pulled[0].h / idle[0].h
        const localX = i => (pulled[i].x - pulled[0].x) / sx - (idle[i].x - idle[0].x)
        const localY = i => (pulled[i].y - pulled[0].y) / sy - (idle[i].y - idle[0].y)
        childDx = localX(childIndex)
        childDy = localY(childIndex)
        assert(childDx * direction > 1 && childDy > 1, 'The grabbed child must move relative to its frame')
        for (const [i, p] of pulled.entries()) {
          if (p.grabbed || p.mirrorsGrab) {
            assert(Math.abs(localX(i) - childDx) < .25 && Math.abs(localY(i) - childDy) < .25,
              'The selection material slipped away from the grabbed radio')
            assert(p.w / (idle[i].w * sx) > 1.001 && p.h / (idle[i].h * sy) > 1.001,
              'The grabbed control and its material must have their own stretch')
          } else {
            assert(Math.abs(localX(i)) < .25 && Math.abs(localY(i)) < .25,
              'An untouched layer moved relative to the frame')
            assert(Math.abs(p.w - idle[i].w * sx) < .25 && Math.abs(p.h - idle[i].h * sy) < .25,
              'An untouched layer stretched independently of the frame')
          }
        }
        const horizontalSy = horizontal[0].h / idle[0].h
        assert(sy > horizontalSy + .0005, 'The frame did not stretch along the new drag axis')
        assert(pulled[childIndex].h / sy > horizontal[childIndex].h / horizontalSy + idle[childIndex].h * .0005,
          'The grabbed control did not stretch along the new drag axis')
      }
      await move(origin)
      await release()
      await expect(header).not.toHaveAttribute('data-dk-glass-motion', '')
      await expect(header).toHaveAttribute('data-clicks', '0')
      await expect(glass).toBeChecked()
      await expect(mode).toHaveAttribute('aria-label', '切换深色模式')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      assert.equal(context.pages().length, 1, 'A drag on the source link opened a new tab')
      await expect(header.locator('[data-dk-glass-motion]')).toHaveCount(0)
      const returned = await centers(control)
      for (const [i, p] of returned.entries()) {
        assert(Math.abs(p.x - idle[i].x) < .1 && Math.abs(p.y - idle[i].y) < .1)
        assert(Math.abs(p.w - idle[i].w) < .1 && Math.abs(p.h - idle[i].h) < .1)
      }
      trips.push({ control: await control.getAttribute('aria-label') || await control.textContent(), dx, dy, childDx, childDy })
    }

    if (touch) {
      const box = await guide.boundingBox(), at = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      await down(at)
      await move({ x: at.x - 50, y: at.y })
      await contact('touchCancel')
      await expect(header).not.toHaveAttribute('data-dk-glass-motion', '')
      await page.evaluate(() => scrollTo({ top: 420, behavior: 'instant' }))
      const startY = await page.evaluate(() => scrollY)
      await down(at)
      for (const delta of [16, 50, 94, 160]) await move({ x: at.x, y: at.y + delta })
      await release()
      await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(startY - 30)
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
    }

    // A fresh press must work immediately after either release or cancellation.
    await activate(guide)
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(guide).toBeFocused()
    await guide.press('Enter')
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await activate(mode)
    await expect(mode).toHaveAttribute('aria-label', '切换浅色模式')
    await activate(mode)
    await expect(mode).toHaveAttribute('aria-label', '切换深色模式')
    await activate(standard)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/默认风格/)
    await activate(glass)
    await expect(header.locator('.eu-suite-material-layer')).toHaveCount(1)
    await activate(brand)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/默认风格/)
    await activate(glass)
    await expect(header.locator('.eu-suite-material-layer')).toHaveCount(1)

    // Confirm native new-tab activation without depending on external network access.
    const href = await source.getAttribute('href')
    await context.route(href, route => route.fulfill({ contentType: 'text/html', body: '<title>Repository</title>' }))
    const [popup] = await Promise.all([page.waitForEvent('popup'), activate(source)])
    await popup.waitForURL(href)
    await popup.close()

    // Regrab the wrapped, narrow header before its spring has settled, reverse
    // direction and then activate the same button immediately after release.
    await page.setViewportSize({ width: 320, height: 700 })
    const narrow = await guide.boundingBox()
    const at = { x: narrow.x + narrow.width / 2, y: narrow.y + narrow.height / 2 }
    for (const direction of [-1, 1]) {
      await down(at)
      await move({ x: at.x + direction * 45, y: at.y })
      if (!reduced) await expect(guide).toHaveAttribute('data-dk-glass-dragging', '')
      await expect(header).not.toHaveAttribute('data-dk-glass-dragging', '')
      await release()
    }
    await down(at)
    await release()
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    return { touch, reduced: reduced ? (touch ? 'system' : 'app') : false, trips, narrowRegrab: true }
  } finally {
    await context.close()
  }
}
