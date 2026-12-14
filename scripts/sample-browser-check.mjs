import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { expect } from '@playwright/test'
import { sampleSource } from './sample-source.mjs'

export async function checkSamples({ page, baseUrl, offlineUrl, check, screenshot, traceOverlayExit,
  assertFloatingSheet, assertFocusTrapped, assertDialogFits, noOverflow, copyDisplayedCode }) {
  const title = page.getByRole('textbox', { name: '封面标题', exact: true })
  const button = name => page.getByRole('button', { name, exact: true })
  const choice = name => button(name).or(page.getByRole('radio', { name, exact: true }))
  const sample = page.locator('.eu-proof-root')
  const layers = [
    { trigger: '预览封面', title: '封面预览', sheet: false },
    { trigger: '查看实现', title: '实现与来源', sheet: true },
  ]
  async function open(library, width = 1440, height = 1000, mode = 'light') {
    await page.goto('about:blank')
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' })
    await page.goto(baseUrl + '?sample&mode=light#' + library)
    await title.waitFor()
    await page.locator('.eu-proof-mat img').evaluate(img => img.decode())
    if (mode === 'dark') await button('切换深色模式').click()
  }
  async function counts() {
    return page.evaluate(() => ({
      filters: document.querySelectorAll('filter[data-profile="convex-squircle"]').length,
      lightLayers: document.querySelectorAll('.dk-light-overlay').length,
      motionSurfaces: document.querySelectorAll('[data-dk-glass-motion]').length,
    }))
  }
  function scriptBytes() {
    return page.evaluate(() => performance.getEntriesByType('resource')
      .filter(entry => new URL(entry.name, location.href).pathname.endsWith('.js')).reduce((sum, entry) => sum + entry.encodedBodySize, 0))
  }

  await check('sample-gallery-entry-switch-preserves-draft-and-cleans-runtime', async () => {
    await page.goto(baseUrl + '#default')
    await page.getByRole('link', { name: '交互样板', exact: true }).click()
    await expect(sample).toHaveAttribute('data-library', 'default')
    await expect(page.locator('.eu-glass-theme')).toHaveCount(0)
    const defaultResources = await page.evaluate(() => performance.getEntriesByType('resource')
      .filter(entry => new URL(entry.name, location.href).pathname.endsWith('.js')).map(entry => new URL(entry.name, location.href).pathname.split('/').at(-1)))
    const defaultScriptBytes = await scriptBytes()
    assert(!defaultResources.some(name => /glass[-.]/.test(name)), 'Default sample loaded a glass chunk')
    await title.fill('沿岸笔记')
    await choice('液态玻璃').click()
    await expect(choice('液态玻璃')).toBeFocused()
    await expect(title).toHaveValue('沿岸笔记')
    await expect(page.locator('.eu-glass-theme')).toHaveCount(1)
    const optics = await page.evaluate(() => CSS.supports('backdrop-filter', 'url("#test")'))
    if (optics) await expect.poll(async () => (await counts()).filters).toBeGreaterThan(0)
    const glass = await counts()
    const additionalScriptBytes = await scriptBytes() - defaultScriptBytes
    await page.getByText('减少动态效果', { exact: true }).click()
    await expect(page.locator('.eu-proof-glass')).toHaveAttribute('data-eu-glass-reduced', 'true')
    await expect.poll(async () => (await counts()).filters).toBe(0)
    const staticFilter = await page.locator('.eu-proof-settings > .eu-suite-material-layer').evaluate(e => getComputedStyle(e, '::before').backdropFilter)
    if (await page.evaluate(() => CSS.supports('backdrop-filter', 'blur(1px)'))) assert.match(staticFilter, /blur\(/)
    await choice('默认风格').click()
    await expect(choice('默认风格')).toBeFocused()
    await expect(title).toHaveValue('沿岸笔记')
    await expect(page.locator('.eu-glass-theme')).toHaveCount(0)
    assert.equal((await counts()).lightLayers, 0)
    await page.goBack()
    await expect(sample).toHaveAttribute('data-library', 'glass')
    await page.getByRole('link', { name: '组件目录', exact: true }).click()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('液态玻璃组件库')
    return { defaultResources, defaultScriptBytes, additionalScriptBytes, glass, reducedFilter: staticFilter }
  })

  for (const library of ['default', 'glass']) {
    await check('sample-' + library + '-form-states-selection-code-and-focus', async () => {
      await open(library)
      await screenshot('sample-' + library + '-light.png')
      const preview = button('预览封面')
      await title.fill(' ')
      await expect(title).toHaveAttribute('aria-invalid', 'true')
      await expect(page.getByText('请输入封面标题', { exact: true })).toBeVisible()
      await expect(preview).toBeDisabled()
      await title.fill('沿岸笔记')
      if (library === 'glass') {
        const picker = page.getByRole('combobox', { name: '封面画幅' })
        await picker.click()
        // Chrome moves focus into the native picker. Locator.press would first
        // refocus the closed control and skip the option the user is operating.
        await page.keyboard.press('End')
        await page.keyboard.press('Enter')
        await expect(picker).toHaveValue('1:1')
      } else {
        await page.getByRole('button', { name: /封面画幅/ }).click()
        await page.getByRole('option', { name: '方形 · 1:1' }).click()
      }
      const cover = page.locator('.eu-proof-mat .eu-proof-print')
      await expect.poll(async () => { const r = await cover.boundingBox(); return Math.abs(r.width - r.height) }).toBeLessThan(1)
      await expect(cover).toContainText('沿岸笔记')
      await choice('禁用').click()
      await expect(preview).toBeDisabled()
      await choice('等待').click()
      await expect(page.locator('.eu-proof-fields button[data-pending]')).toContainText('准备预览')
      await title.press('Enter')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await choice('正常').click()
      await preview.click()
      const dialog = page.getByRole('dialog', { name: '封面预览' })
      await expect(dialog).toContainText('沿岸笔记')
      await assertFocusTrapped(dialog)
      await button('关闭封面预览').click()
      await expect(preview).toBeFocused()
      await button('查看实现').click()
      const drawer = page.getByRole('dialog', { name: '实现与来源' })
      await expect(drawer.getByRole('link', {
        name: library === 'glass' ? '玻璃材质来源（GPL-3.0-only）' : '默认组件来源（Apache-2.0）',
        exact: true,
      })).toHaveAttribute('href', /^https:\/\/github\.com\//)
      await expect(drawer.locator('.eu-proof-sources')).not.toContainText(/Desktop[ -]UI[ -]Kit|HeroUI|Ethen Studio/)
      const readSample = file => readFileSync(new URL('../preview/samples/' + file, import.meta.url), 'utf8')
      const source = sampleSource(readSample(library + '-form.tsx'), readSample('model.ts'), library)
      const displayed = await drawer.getByLabel('封面表单源码', { exact: true }).innerText()
      assert.equal(displayed.replace(/\r\n/g, '\n'), source.replace(/\r\n/g, '\n'))
      await copyDisplayedCode(drawer)
      await expect(drawer.locator('pre')).toContainText(library === 'glass' ? '@ethengod/ui/glass.css' : '@ethengod/ui/styles.css')
      await assertFocusTrapped(drawer)
      await page.keyboard.press('Escape')
      await expect(button('查看实现')).toBeFocused()
    })
    await check('sample-' + library + '-desktop-exit-frames', async () => {
      const traces = []
      for (const mode of ['light', 'dark']) {
        await open(library, 1360, 900, mode)
        if (mode === 'dark') await screenshot('sample-' + library + '-dark.png')
        for (const layer of layers) {
          const result = await traceOverlayExit({
            trigger: button(layer.trigger), dialog: page.getByRole('dialog', { name: layer.title }),
            kind: library, drawer: layer.sheet, close: () => page.keyboard.press('Escape'),
          })
          traces.push({ mode, title: layer.title, observedExitFrames: result.observedExitFrames,
            focusReturned: result.focusReturned, opacity: result.opacity,
            filters: [...new Set(result.samples.filter(frame => frame.exiting).map(frame => frame.lensFilter))],
          })
        }
      }
      return traces
    })
    await check('sample-' + library + '-controlled-reopen-during-exit', async () => {
      await open(library)
      const evidence = []
      for (const layer of layers) {
        const trigger = button(layer.trigger)
        const dialog = page.getByRole('dialog', { name: layer.title })
        await trigger.click()
        await assertDialogFits(dialog)
        // A centered dialog can fit before its first visible entry frame. Escape
        // at that instant legitimately closes it without a retained exit.
        await expect.poll(() => dialog.evaluate(node => {
          const overlay = node.closest('.eu-glass-overlay, .modal__backdrop, .drawer__backdrop')
          const shade = overlay.querySelector('.eu-glass-shade') ?? overlay
          return node.contains(document.activeElement) && getComputedStyle(shade).opacity === '1'
            && !overlay.matches('[data-entering]') && !overlay.querySelector('[data-entering]')
        })).toBe(true)
        const handle = await trigger.elementHandle()
        assert(handle)
        // The pointer remains blocked by the retiring backdrop. Exercise the
        // controlled case separately by activating the real trigger in its exit.
        const armed = await dialog.evaluateHandle((element, trigger) => {
          const overlay = element.closest('.eu-glass-overlay, .modal__backdrop, .drawer__backdrop')
          const state = { reopened: false, stop: () => observer.disconnect() }
          const observer = new MutationObserver(() => {
            if (!overlay.isConnected || (!overlay.hasAttribute('data-exiting') && !overlay.querySelector('[data-exiting]'))) return
            observer.disconnect()
            const exits = overlay.getAnimations({ subtree: true })
              .filter(a => Number.isFinite(a.effect?.getComputedTiming().endTime)).map(a => a.finished)
            trigger.click()
            Promise.allSettled(exits).then(() => requestAnimationFrame(() => requestAnimationFrame(() => {
              state.reopened = overlay.isConnected && !overlay.matches('[data-exiting]') && !overlay.querySelector('[data-exiting]')
            })))
          })
          observer.observe(overlay, { attributes: true, subtree: true, attributeFilter: ['data-exiting'] })
          return state
        }, handle)
        try {
          await page.keyboard.press('Escape')
          await expect.poll(() => armed.evaluate(state => state.reopened),
            { message: 'The real trigger must reverse the mounted exiting overlay', timeout: 2500 }).toBe(true)
          await expect(dialog).toBeVisible()
          await expect(page.locator('.eu-glass-overlay, .modal__backdrop, .drawer__backdrop')).toHaveCount(1)
          await assertFocusTrapped(dialog)
          await button('关闭' + layer.title).click()
          await expect(dialog).not.toBeAttached()
          await expect(trigger).toBeFocused()
          evidence.push({ title: layer.title, reopenedWhileExiting: true, focusReturned: true })
        } finally {
          await armed.evaluate(state => state.stop()).catch(() => {})
          await armed.dispose()
          await handle.dispose()
        }
      }
      return evidence
    })
    for (const width of [320, 390]) {
      await check('sample-' + library + '-' + width + '-dismiss-and-immediate-reopen', async () => {
        await open(library, width, 780, width === 320 ? 'light' : 'dark')
        await noOverflow('sample page')
        await screenshot('sample-' + library + '-' + width + '.png')
        const evidence = []
        for (const layer of layers) {
          const trigger = button(layer.trigger)
          const dialog = page.getByRole('dialog', { name: layer.title })
          await trigger.click()
          const size = await assertDialogFits(dialog)
          const gaps = library === 'glass' && layer.sheet ? await assertFloatingSheet(page.locator('.dk-dialog[data-variant="sheet"]')) : undefined
          await noOverflow('sample portal')
          await screenshot('sample-' + library + '-' + width + (layer.sheet ? '-sheet' : '-dialog') + '.png')
          // Real pointer input immediately follows dismiss. Playwright waits only
          // while the retained overlay is still intercepting the trigger.
          await page.keyboard.press('Escape')
          await trigger.click()
          await expect(dialog).toBeVisible()
          await expect(page.getByRole('dialog')).toHaveCount(1)
          await assertFocusTrapped(dialog)
          await page.mouse.click(2, 2)
          await expect(dialog).not.toBeAttached()
          await expect(trigger).toBeFocused()
          const overflow = await page.evaluate(() => document.documentElement.style.overflow)
          assert.notEqual(overflow, 'hidden')
          evidence.push({ title: layer.title, size, gaps, pointerReopen: true })
        }
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await expect(sample).toHaveAttribute('data-reduce-motion', 'true')
        await button('查看实现').click()
        await button('关闭实现与来源').click()
        await expect(button('查看实现')).toBeFocused()
        return evidence
      })
    }
  }

  await check('sample-single-file-opens-both-styles-offline', async () => {
    const requests = []
    const onRequest = request => { if (/^https?:/.test(request.url())) requests.push(request.url()) }
    page.on('request', onRequest)
    try {
      await page.goto(offlineUrl)
      await page.getByRole('link', { name: '交互样板', exact: true }).click()
      for (const [library, label] of [['default', '默认风格'], ['glass', '液态玻璃']]) {
        await choice(label).click()
        await expect(sample).toHaveAttribute('data-library', library)
        await page.locator('.eu-proof-mat img').evaluate(img => img.decode())
        await button('预览封面').click()
        await button('关闭封面预览').click()
        await expect(button('预览封面')).toBeFocused()
      }
      assert.deepEqual(requests, [])
      return { styles: 2, protocol: 'file:', externalRequests: requests.length }
    } finally {
      page.off('request', onRequest)
    }
  })
}
