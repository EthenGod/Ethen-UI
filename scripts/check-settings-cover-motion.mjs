import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'

const [url = 'http://127.0.0.1:4184/', output = 'artifacts/v7-review/motion/final',
  review = new URL('review/', url).href] = process.argv.slice(2)
mkdirSync(output, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
const report = { browser: browser.version(), covers: [], settings: [], notices: [], errors: [] }
const pageTop = element => element.getBoundingClientRect().top + scrollY

async function cover(page, library, profile) {
  const entry = new URL('?sample#' + library, url)
  if (profile[2] === 'app') entry.searchParams.set('motion', 'reduced')
  await page.goto(entry.href)
  await expect(page.locator('.eu-proof-root')).toHaveAttribute('data-library', library)
  const title = page.getByRole('textbox', { name: '封面标题' })
  const submit = page.locator('.eu-proof-fields button[type="submit"]')
  await title.focus()
  const before = await submit.evaluate(pageTop)
  await title.fill('')
  await expect(submit).toBeDisabled()
  const invalid = await submit.evaluate(pageTop)
  await title.fill('Tidal Shore')
  const valid = await submit.evaluate(pageTop)
  assert(Math.max(before, invalid, valid) - Math.min(before, invalid, valid) <= 1, 'Validation displaced the preview action')
  await title.evaluate(el => el.setSelectionRange(2, 6, 'backward'))

  const panel = page.getByRole('dialog', { name: '封面预览' })
  for (const scenario of ['plain', 'nested', 'displaced']) {
    await title.press('Enter')
    await expect(panel).toBeAttached()
    if (scenario !== 'plain') {
      // Exercise the fallback's composition guard, then a real dialog above
      // the cover. Dismissing the top dialog must leave the cover available.
      await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown',
        { key: 'Escape', isComposing: true, bubbles: true, cancelable: true })))
      await expect(panel).toBeAttached()
      await page.evaluate(displace => {
        const nested = document.createElement('dialog')
        nested.setAttribute('aria-label', '测试子弹窗')
        nested.textContent = 'Esc'
        document.body.append(nested)
        nested.addEventListener('close', () => nested.remove(), { once: true })
        nested.showModal()
        if (displace) {
          // A native child can lose focus before the parent receives its
          // delayed autofocus. The entry bridge must leave Escape to the UA.
          nested.blur()
          const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
          if (document.activeElement !== document.body || !nested.matches(':modal')) throw Error('Expected a modal with focus on body')
          if (!document.body.dispatchEvent(escape)) throw Error('The entering parent intercepted Escape for the native child')
        }
      }, scenario === 'displaced')
      await page.keyboard.press('Escape')
      await expect(page.locator('dialog[aria-label="测试子弹窗"]')).toHaveCount(0)
      await expect(panel).toBeAttached()
    }
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
    await expect(title).toBeFocused()
    assert.deepEqual(await title.evaluate(el => [el.selectionStart, el.selectionEnd, el.selectionDirection]), [2, 6, 'backward'])
  }
  report.covers.push({ library, profile, before, invalid, valid, firstEscapeClosed: true, nestedAndCompositionPassed: true })
}

async function settings(page, profile) {
  const entry = new URL('?case=settings', review)
  if (profile[2] === 'app') entry.searchParams.set('reduced', '1')
  const longLabel = profile[0] === 320 && profile[2] === 'app'
  if (longLabel) entry.searchParams.set('long-save', '1')
  await page.goto(entry.href)
  const field = page.getByRole('textbox', { name: '项目名称' })
  const save = page.getByRole('button', { name: longLabel ? '保存项目设置并同步到共享影集' : '保存设置', exact: true })
  const footer = page.locator('.eu-settings-footer')
  const initial = await footer.evaluate(pageTop)
  await field.fill('')
  await save.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  // Capture the layout boxes when the request changes state. A delayed
  // assertion can miss pending, and the press transform is intentional.
  const record = await footer.evaluateHandle(node => {
    const form = node.closest('form')
    const sample = () => ({
      busy: form.getAttribute('aria-busy'),
      overflow: node.scrollWidth - node.clientWidth,
      buttons: [...node.querySelectorAll('button')].map(b => [b.offsetLeft, b.offsetTop, b.offsetWidth, b.offsetHeight]),
    })
    const frames = [sample()]
    const observer = new MutationObserver(() => frames.push(sample()))
    observer.observe(form, { attributeFilter: ['aria-busy'] })
    return () => { observer.disconnect(); return frames }
  })
  const before = await footer.evaluate(pageTop)
  await save.press('Space')
  const error = page.getByText('请填写名称', { exact: true })
  await expect(error).toBeVisible()
  const failed = await footer.evaluate(pageTop)
  await field.fill('可重试')
  await save.press('Space')
  await expect(error).toHaveCount(0)
  await expect(page.locator('.eu-settings-form')).toHaveAttribute('aria-busy', 'false')
  const retried = await footer.evaluate(pageTop)
  const positions = [initial, before, failed, retried]
  assert(Math.max(...positions) - Math.min(...positions) <= 1, 'A status change displaced the save controls')
  const actions = await record.evaluate(stop => stop())
  await record.dispose()
  assert.deepEqual(actions.map(v => v.busy), ['false', 'true', 'false', 'true', 'false'])
  assert.equal(actions[0].buttons.length, 2)
  for (const frame of actions) {
    assert(frame.overflow <= 1, 'Settings actions must fit the footer')
    assert.deepEqual(frame.buttons, actions[0].buttons, 'A request moved a settings action')
  }
  report.settings.push({ profile, initial, before, failed, retried, actions })
}

async function notice(page, profile, reduced) {
  const entry = new URL('#default', url)
  if (profile[2] === 'app') entry.searchParams.set('motion', 'reduced')
  await page.goto(entry.href)
  const card = page.locator('[data-component="feedback"]'), notice = card.locator('.eu-notice')
  await notice.evaluate(el => {
    const color = () => getComputedStyle(el).backgroundColor
    window.noticeStates = []
    const observer = new MutationObserver(() => {
      const animation = el.getAnimations().find(a => a.transitionProperty === 'background-color')
      const at = fraction => {
        if (animation) {
          animation.pause()
          animation.currentTime = animation.effect.getTiming().duration * fraction
        }
        return color()
      }
      const first = at(0), middle = at(.5), end = at(1)
      window.noticeStates.push({ first, middle, end, transition: Boolean(animation) })
      if (window.noticeStates.length === 1) at(.5)
      else { animation?.finish(); observer.disconnect() }
    })
    observer.observe(el, { attributes: true, attributeFilter: ['data-tone'] })
    color()
  })
  await card.getByRole('button', { name: '错误' }).press('Space')
  await expect(notice).toHaveAttribute('data-tone', 'danger')
  await card.getByRole('button', { name: '成功' }).press('Space')
  await expect(notice).toHaveAttribute('data-tone', 'success')
  await expect(page.getByText('所有内容均已同步。', { exact: true })).toBeVisible()
  const [change, reverse] = await page.evaluate(() => window.noticeStates)
  if (reduced) {
    assert.equal(change.first, change.end)
    assert.equal(reverse.first, reverse.end)
  } else {
    assert(change.transition && reverse.transition)
    assert.notEqual(change.first, change.middle)
    assert.notEqual(change.end, change.middle)
    assert.equal(reverse.first, change.middle, 'A rapid reversal must start from the currently painted colour')
  }
  report.notices.push({ profile, change, reverse })
}

try {
  for (const profile of [[1150, 820, 'full'], [320, 700, 'full'], [640, 340, 'system'], [320, 700, 'app']]) {
    const [width, height, preference] = profile
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: preference === 'system' ? 'reduce' : 'no-preference',
      hasTouch: width === 320, colorScheme: width === 320 ? 'dark' : 'light' })
    page.on('pageerror', error => report.errors.push(error.message))
    try {
      for (const library of ['default', 'glass']) await cover(page, library, profile)
      await settings(page, profile)
      await notice(page, profile, preference !== 'full')
      if (width === 320 && preference === 'full') {
        // The saved and dirty badges used to straddle a wrap boundary here.
        await page.setViewportSize({ width: 390, height })
        await settings(page, [390, height, preference])
      }
    } finally { await page.close() }
  }
  assert.deepEqual(report.errors, [])
  console.log(report.covers.length, 'cover validation and dismissal cases,', report.settings.length, 'settings retries and', report.notices.length, 'notice reversals passed')
} catch (error) {
  report.errors.push(String(error))
  throw error
} finally {
  writeFileSync(join(output, 'settings-cover.json'), JSON.stringify(report, null, 2) + '\n')
  await browser.close()
}
