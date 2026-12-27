import { collections, gallerySize } from './gallery-inventory.mjs'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { checkSamples } from './sample-browser-check.mjs'
import { checkReading } from './reading-browser-check.mjs'
import { checkAnnotatedShell } from './annotation-shell-check.mjs'
import { checkAlbumSurfaces } from './check-album-surfaces.mjs'
import { checkSpotlightInput } from './check-spotlight-input.mjs'
import { checkFocusSearch } from './check-focus-search.mjs'
import { checkSpotlightPresence } from './check-spotlight-presence.mjs'
import { checkGallerySearch } from './check-gallery-search.mjs'
import { checkCollections } from './check-collections.mjs'
import { checkEssentials, checkGlassRows } from './check-essentials.mjs'
import { checkCivilDates } from './collections/calendar-civil.mjs'
import { checkNavigationFeedback } from './check-navigation-feedback.mjs'
import { checkChoiceFeedback } from './check-choice-feedback.mjs'
import { checkOverlayInput } from './check-overlay-input.mjs'
import { checkSampleMotion } from './check-sample-motion.mjs'
import { checkMotionFallbacks, checkObserverFallbacks } from './check-motion-fallbacks.mjs'
import { checkGallerySkeleton } from './check-gallery-skeleton.mjs'
import { checkInlineDirection } from './check-inline-direction.mjs'
import { checkCompactTargets, checkInputCapabilities } from './check-input-capabilities.mjs'
import { checkCompactGallery, checkResponsiveGallery } from './check-responsive-gallery.mjs'
import { checkGalleryIconStates } from './check-gallery-icon-states.mjs'
import { checkGalleryIcons } from './check-gallery-icons.mjs'
import { checkGlassContentPose } from './check-glass-content-pose.mjs'
import { checkGlassPhysicalAudit } from './check-glass-physical-audit.mjs'
import { checkGlassGestureInventory } from './check-glass-gesture-inventory.mjs'
import { checkFrameTiming } from './check-frame-timing.mjs'
import { checkGlassGestureScope, checkReadingPreviewEdge } from './check-glass-gesture-scope.mjs'
import { checkInterruptedDrags } from './check-interrupted-drags.mjs'
import { checkIconVocabulary } from './check-icon-vocabulary.mjs'
import { checkSemanticIconMotion } from './check-semantic-icon-motion.mjs'
import { checkGlassRailMaterial } from './check-glass-rail-material.mjs'
import { checkGlassSwitchLens, checkRailBrightness } from './check-rail-switch-motion.mjs'
import { checkNestedRailMotion } from './check-nested-rail-motion.mjs'
import { checkDocumentRailMotion } from './check-document-rail-motion.mjs'
import { checkDocumentRailControl } from './check-document-rail-control.mjs'
import { checkDetailMotion } from './check-detail-motion.mjs'
import { checkControlPaint } from './check-control-paint.mjs'
import { checkGuideTextBoundary } from './check-guide-text-boundary.mjs'
import { checkNarrowControls } from './check-narrow-controls.mjs'
import { checkGlassSelectionTravel } from './check-glass-selection-travel.mjs'
import { checkButtonFeedback } from './check-button-feedback.mjs'
import { checkGlassSliderFill } from './check-glass-slider-fill.mjs'
import { checkGlassPopupPresence } from './check-glass-popup-presence.mjs'
import { checkGlassPointerLight, checkPressedGlassInk } from './check-glass-pointer-light.mjs'
import { checkGlassInspectorLayers } from './check-glass-inspector-layers.mjs'
import { sampleAnimation, samplingRate } from './browser-animation-sampling.mjs'

// Tests the shipped component gallery, never the Vite development server.
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const previewRoot = join(projectRoot, 'out')
const artifactRoot = process.env.ETHEN_BROWSER_ARTIFACTS ? resolve(process.env.ETHEN_BROWSER_ARTIFACTS) : join(projectRoot, 'artifacts')
const offlinePath = join(previewRoot, 'Ethen-UI-Preview.html')
assert(existsSync(join(previewRoot, 'index.html')), 'Run npm run build before browser verification.')
assert(existsSync(offlinePath), 'The standalone offline preview is missing. Run npm run build:preview.')
mkdirSync(artifactRoot, { recursive: true })

const report = {
  startedAt: new Date().toISOString(),
  target: 'production component gallery and standalone file',
  checks: [],
  screenshots: [],
  pageErrors: [],
  consoleErrors: [],
  failedRequests: [],
}
const mimeTypes = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png' }
const server = createServer((request, response) => {
  const pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname)
  if (pathname === '/favicon.ico') { response.writeHead(204); response.end(); return }
  const file = resolve(previewRoot, `.${pathname === '/' ? '/index.html' : pathname}`)
  if (!file.startsWith(previewRoot + sep) || !existsSync(file) || !statSync(file).isFile()) {
    response.writeHead(404); response.end('Not found'); return
  }
  response.writeHead(200, { 'content-type': mimeTypes[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
  response.end(readFileSync(file))
})
await new Promise((accept, reject) => { server.once('error', reject); server.listen(Number(process.env.PORT ?? 0), '127.0.0.1', accept) })
const address = server.address()
const baseUrl = `http://127.0.0.1:${address.port}/`
let browser
let page
let suite = 'startup'

async function frames() {
  await page.evaluate(() => new Promise(accept => requestAnimationFrame(() => requestAnimationFrame(accept))))
}
async function screenshot(name, fullPage = false) {
  await frames()
  await page.screenshot({ path: join(artifactRoot, name), fullPage, animations: 'disabled' })
  report.screenshots.push(name)
}
async function check(name, run) {
  suite = name
  const started = performance.now()
  try {
    const evidence = await run()
    report.checks.push({ name, passed: true, durationMs: Math.round(performance.now() - started), ...(evidence ? { evidence } : {}) })
    console.log(`PASS ${name}`)
  } catch (error) {
    report.checks.push({ name, passed: false, durationMs: Math.round(performance.now() - started), error: error.stack ?? String(error) })
    console.error(`FAIL ${name}: ${error.message}`)
    if (page && !page.isClosed()) {
      try { await screenshot(`failure-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`) } catch { /* Keep the original failure. */ }
    }
  }
}
// React can insert the first CJK text after the load event. Let its request
// finish before the next navigation, while still reporting every failed asset.
async function fontsReady() {
  await page.evaluate(async () => {
    document.body.getBoundingClientRect()
    await document.fonts.ready
  })
}
async function fresh(width = 1440, height = 1000, url = baseUrl) {
  // A hash-only goto is a same-document navigation and preserves React state.
  await page.goto('about:blank')
  await page.setViewportSize({ width, height })
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' })
  const location = new URL(url)
  // Existing visual and gesture cases use the light palette unless explicitly varied.
  if (!location.searchParams.has('mode')) location.searchParams.set('mode', 'light')
  await page.goto(location.href, { waitUntil: 'load' })
  await page.getByRole('heading', { level: 1, name: /^(默认风格|液态玻璃)组件库$/ }).waitFor()
  const library = new URL(url).hash === '#glass' ? 'glass' : 'default'
  await expect(root()).toHaveAttribute('data-library', library)
  await expect(cards()).toHaveCount(collections[library].ids.length)
  await fontsReady()
  await frames()
}
const networkRequests = []
const card = id => page.locator(`[role="article"][data-component="${id}"]`)
const cards = () => page.locator('[role="article"][data-component]')
const search = () => page.getByLabel('搜索组件', { exact: true })
const root = () => page.locator('.eu-suite-root')
const inspector = () => page.locator('.eu-suite-inspector')
const stylesNav = () => page.getByRole('navigation', { name: '组件库风格', exact: true })
const libraryChoice = library => stylesNav().getByRole('button', { name: collections[library].label, exact: true })
  .or(stylesNav().getByRole('radio', { name: collections[library].label, exact: true }))
const detailChoice = (dialog, label) => dialog.getByRole('button', { name: label, exact: true })
  .or(dialog.getByRole('radio', { name: label, exact: true }))
// A neighboring trigger takes the actual accessible surface, including its lens.
async function expectHintHandoff(previous, next, text, { shared = true, resize = false, reverseTab = false } = {}) {
  const tip = page.getByRole('tooltip')
  const surface = await tip.elementHandle()
  const width = await surface.evaluate(node => node.offsetWidth)
  try {
    if (reverseTab) {
      const id = await surface.getAttribute('id')
      await page.keyboard.down('Shift')
      try {
        await frames()
        assert.equal(await previous.getAttribute('aria-describedby'), id, 'Shift alone must keep the active tooltip')
        await page.keyboard.press('Tab')
      } finally {
        await page.keyboard.up('Shift')
      }
      await expect(next).toBeFocused()
    } else await next.hover()
    await expect(tip).toHaveText(text)
    assert.equal(await tip.evaluate((node, prior) => node === prior, surface), shared, 'Only nearby tips share a DOM surface')
    if (resize) assert.notEqual(await tip.evaluate(node => node.offsetWidth), width, 'The bubble must fit the new text')
    await expect(next).toHaveAttribute('aria-describedby', await tip.getAttribute('id'))
    await expect(previous).not.toHaveAttribute('aria-describedby', /.+/)
  } finally {
    await surface.dispose()
  }
}

async function expectGlassCloseShape(dialog) {
  const close = dialog.locator('.dk-dialog-header').getByRole('button')
  await expect(close).toHaveCSS('width', '44px')
  await expect(close).toHaveCSS('height', '44px')
  const face = await close.locator('svg').evaluate(icon => {
    const style = getComputedStyle(icon)
    return { radius: style.borderTopLeftRadius, size: parseFloat(style.width) }
  })
  assert(face.radius.endsWith('px') && parseFloat(face.radius) > 0 && parseFloat(face.radius) < face.size / 2,
    'The close icon should have rounded corners inside the full hit target')
}

async function expectSelected(control) {
  const attribute = await control.getAttribute('role') === 'radio' ? 'aria-checked' : 'aria-pressed'
  await expect(control).toHaveAttribute(attribute, 'true')
}
async function chooseLibrary(library) {
  await libraryChoice(library).click()
  // Resolve the actual toggle-group semantics again after switching the active collection.
  await expectSelected(libraryChoice(library))
  await expect(root()).toHaveAttribute('data-library', library)
  await expect(search()).toHaveValue('')
  await expect(cards()).toHaveCount(collections[library].ids.length)
  await expect(page).toHaveTitle(collections[library].title + ' — Ethen UI')
  await frames()
}
async function noOverflow(label) {
  const dimensions = await page.evaluate(() => ({
    viewport: innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    offenders: [...document.querySelectorAll('body *')].filter(element => {
      const rect = element.getBoundingClientRect()
      const style = getComputedStyle(element)
      return rect.width > 0 && style.visibility !== 'hidden' && style.display !== 'none' && (rect.right > innerWidth + 2 || rect.left < -2) && !element.closest('svg')
    }).slice(0, 12).map(element => ({ tag: element.tagName, class: String(element.className), left: element.getBoundingClientRect().left, right: element.getBoundingClientRect().right })),
  }))
  assert(dimensions.document <= dimensions.viewport + 1, `${label} overflow: ${JSON.stringify(dimensions)}`)
  return dimensions
}
async function assertDialogFits(dialog) {
  await expect(dialog).toBeVisible()
  const viewport = page.viewportSize()
  // Wait for an entering sheet to reach its resting position before measuring it.
  await expect.poll(async () => {
    const rect = await dialog.boundingBox()
    return !!rect && rect.x >= -1 && rect.y >= -1 && rect.x + rect.width <= viewport.width + 1 && rect.y + rect.height <= viewport.height + 1
  }).toBe(true)
  const rect = await dialog.boundingBox()
  return { width: rect.width, height: rect.height, viewport: viewport.width }
}
async function assertFloatingSheet(sheet) {
  await assertDialogFits(sheet)
  // The panel can already fit inside the viewport during the last part of its slide.
  // Measure its resting gaps after the panel's own entrance, excluding child animations.
  await sheet.evaluate(async panel => {
    await new Promise(requestAnimationFrame)
    const entrance = panel.getAnimations().filter(a => Number.isFinite(a.effect?.getComputedTiming().endTime))
    await Promise.allSettled(entrance.map(animation => animation.finished))
  })
  const rect = await sheet.boundingBox()
  const viewport = page.viewportSize()
  const gaps = { left: rect.x, top: rect.y, right: viewport.width - rect.x - rect.width, bottom: viewport.height - rect.y - rect.height }
  assert(Object.values(gaps).every(gap => gap >= 4), `The sheet must float inside all four edges: ${JSON.stringify(gaps)}`)
  assert(await sheet.evaluate(element => parseFloat(getComputedStyle(element).borderTopLeftRadius)) > 0, 'The sheet must keep rounded corners')
  return gaps
}
async function assertFocusTrapped(dialog) {
  for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab']) {
    await page.keyboard.press(key)
    assert(await dialog.evaluate(element => element.contains(document.activeElement)), 'Focus must remain in the open dialog')
  }
}
async function setReducedMotion(enabled) {
  const control = page.getByLabel('减少动态效果', { exact: true })
  if (await control.isChecked() !== enabled) await page.getByText('减少动态效果', { exact: true }).click()
  await expect(control).toBeChecked({ checked: enabled })
}
async function assertMotionStopped(locator) {
  const durations = await locator.evaluate(element => {
    const style = getComputedStyle(element)
    return { transition: style.transitionDuration, animation: style.animationDuration }
  })
  for (const duration of Object.values(durations).flatMap(value => value.split(','))) {
    const seconds = parseFloat(duration) * (duration.trim().endsWith('ms') ? .001 : 1)
    assert(seconds <= .001, `Reduced motion must suppress visible timing: ${JSON.stringify(durations)}`)
  }
  return durations
}
async function copyDisplayedCode(dialog) {
  const displayed = await dialog.locator('pre').last().innerText()
  await dialog.getByRole('button', { name: '复制代码', exact: true }).click()
  await expect(dialog.getByRole('button', { name: '已复制', exact: true })).toBeVisible()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), displayed, 'Clipboard content must match the displayed example')
}
async function drag(from, to) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  try { await page.mouse.move(to.x, to.y, { steps: 10 }) } finally { await page.mouse.up() }
}

async function expectGlassThemeState(attribute, value) {
  const themes = page.locator('.eu-glass-theme')
  await expect.poll(() => themes.count()).toBeGreaterThan(0)
  await expect.poll(() => themes.evaluateAll((elements, expected) => elements.every(element => element.getAttribute(expected.attribute) === expected.value), { attribute, value })).toBe(true)
}

/** Capture real painted-frame state; a screenshot with animations disabled cannot catch an exit flash. */
async function traceOverlayExit({ trigger, dialog, kind, close, drawer = false }) {
  await trigger.scrollIntoViewIfNeeded()
  await frames()
  const selectors = kind === 'glass' ? ['.eu-glass-overlay', '.dk-dialog']
    : drawer ? ['.drawer__backdrop', '.drawer__content'] : ['.modal__backdrop', '.modal__container']
  const probe = await page.evaluateHandle(selectors => {
    const wallpaperSelector = '.eu-suite-wallpaper, .eu-proof-scene'
    const originalWallpaper = document.querySelector(wallpaperSelector)
    const wallpaperAppearance = element => element ? JSON.stringify(['', '::before', '::after'].map(pseudo => {
      const style = getComputedStyle(element, pseudo || null)
      return [style.backgroundImage, style.backgroundColor, style.opacity, style.visibility, style.display]
    // The incident source moves behind the glass as the user changes target.
    // Keep checking every static wallpaper layer and its original node.
    }).concat(Array.from(element.children).map(child => child.outerHTML))) : null
    const originalAppearance = wallpaperAppearance(originalWallpaper)
    const readPage = () => {
      const rootRect = document.querySelector('.eu-suite-root, .eu-proof-root').getBoundingClientRect()
      const mainRect = document.querySelector('.eu-suite-main, .eu-proof-main').getBoundingClientRect()
      const wallpaper = document.querySelector(wallpaperSelector)
      return {
        rootX: rootRect.x, rootWidth: rootRect.width, mainX: mainRect.x, mainWidth: mainRect.width,
        scrollX, scrollY, clientWidth: document.documentElement.clientWidth,
        wallpaperCount: document.querySelectorAll(wallpaperSelector).length,
        sameWallpaper: wallpaper === originalWallpaper,
        sameWallpaperAppearance: wallpaperAppearance(wallpaper) === originalAppearance,
      }
    }
    const before = readPage()
    let frame
    let timeout
    let finish
    const events = new AbortController()
    let held = []
    function release() {
      for (const animation of held) if (animation.playState === 'paused') animation.play()
      held = []
    }
    const state = {
      before,
      finished: null,
      nativeFade: false,
      stop() { cancelAnimationFrame(frame); clearTimeout(timeout); events.abort(); release() },
      begin(element, kind, timeoutMs) {
        const overlay = element.closest(selectors[0])
        const lens = element.closest(selectors[1])
        if (!overlay || !lens) throw new Error('The actual modal overlay and animated surface must be present')
        const shade = overlay.querySelector('.eu-glass-shade')
        const opened = readPage()
        const samples = []
        const started = performance.now()
        let detachedFrames = 0
        const phases = [.5, .85, .99]
        let phase = -1, heldFrames = 0
        const seek = index => {
          phase = index
          heldFrames = 0
          for (const a of held) a.currentTime = a.effect.getTiming().duration * phases[phase]
        }
        if (kind === 'glass') {
          overlay.addEventListener('transitionrun', event => {
            if (!overlay.hasAttribute('data-exiting') || (event.target !== shade && event.target !== lens)) return
            const animations = [shade, lens].flatMap(node => node.getAnimations())
              .filter(a => a instanceof CSSTransition && a.playState === 'running')
            if (!animations.some(a => a.effect.target === shade && a.transitionProperty === 'opacity')) return
            if (lens.dataset.variant === 'dialog' && !animations.some(a => a.transitionProperty === '--eu-glass-dialog-strength')) return
            events.abort()
            held = animations
            for (const a of held) a.pause()
            seek(0)
          }, { signal: events.signal })
        }
        state.finished = new Promise(resolve => {
          finish = timedOut => {
            state.stop()
            resolve({ before, opened, samples, timedOut, blurSupported: CSS.supports('backdrop-filter', 'blur(1px)') })
          }
        })
        const sample = () => {
          const overlayConnected = overlay.isConnected
          const lensConnected = lens.isConnected
          const connected = overlayConnected && lensConnected
          const overlayStyle = connected ? getComputedStyle(overlay) : null
          const lensStyle = connected ? getComputedStyle(lens) : null
          const lensFilter = connected && kind === 'glass'
            ? getComputedStyle(lens, lens.dataset.variant === 'sheet' ? '::before' : null).backdropFilter : null
          const filterId = lensFilter?.match(/url\(["']?[^)]*?#([^)"']+)/)?.[1]
          samples.push({
            time: performance.now() - started, phase: held.length ? phases[phase] : null,
            connected,
            overlayConnected,
            lensConnected,
            exiting: connected && (overlay.hasAttribute('data-exiting') || lens.hasAttribute('data-exiting')),
            backdropOpacity: overlayStyle ? Number(overlayStyle.opacity) : null,
            lensOpacity: lensStyle ? Number(lensStyle.opacity) : null,
            contentOpacity: connected && kind === 'glass' ? Number(getComputedStyle(element).opacity) : null,
            lensFilter, liveFilter: filterId ? document.getElementById(filterId)?.localName === 'filter' : null,
            shadeOpacity: connected && shade ? Number(getComputedStyle(shade).opacity) : null,
            overlayBackgroundImage: overlayStyle?.backgroundImage ?? null,
            shadeBackgroundImage: connected && shade ? getComputedStyle(shade).backgroundImage : null,
            overlayWallpapers: connected ? overlay.querySelectorAll('.eu-suite-wallpaper, .eu-lg-wallpaper, .eu-proof-scene').length : 0,
            ...readPage(),
          })
          // Keep each native animation at the same phase across a paint, then
          // resume it for actual completion, unmount and focus restoration.
          if (held.length && ++heldFrames === 2) {
            if (phase + 1 < phases.length) seek(phase + 1)
            else release()
          }
          detachedFrames = overlayConnected || lensConnected ? 0 : detachedFrames + 1
          if (detachedFrames >= 3) finish(false)
          else frame = requestAnimationFrame(sample)
        }
        // Sample before the real close action, then continuously through unmount and focus restoration.
        sample()
        timeout = setTimeout(() => finish(true), timeoutMs)
      },
    }
    document.addEventListener('transitionrun', event => {
      if (event.propertyName === 'opacity' && event.target.matches(selectors[0] + '[data-exiting]')) state.nativeFade = true
    }, { capture: true, signal: events.signal })
    return state
  }, selectors)
  const clockRate = kind === 'glass' ? samplingRate : .15
  const timeoutMs = 5000
  async function openSettled() {
    // The trigger was scrolled into view before we measured the page.
    // A retry while it springs back must not realign it to the viewport edge.
    await trigger.click({ scroll: 'none' })
    await expect(dialog).toBeVisible()
    // RAC installs its entering flags on a subsequent frame. Let them mount
    // before deciding that the entrance has settled.
    await frames()
    await expect.poll(() => dialog.evaluate((element, selectors) => {
      const nodes = selectors.map(selector => element.closest(selector))
      return nodes.every(node => node && !node.hasAttribute('data-entering'))
    }, selectors)).toBe(true)
    await frames()
  }
  let evidence
  try {
    await openSettled()
    // Complete the real interaction at normal speed in both styles. Even
    // the entire default fade can fit between two software-rendered frames.
    // Inspect a second exit on a slower animation clock without slowing input.
    await close()
    await expect(dialog).not.toBeAttached()
    await expect(trigger).toBeFocused()
    if (kind === 'default') assert(await probe.evaluate(state => state.nativeFade), 'Missing default backdrop fade at normal speed')
    await openSettled()
    const element = await dialog.elementHandle()
    assert(element, 'The open dialog must have a DOM node')
    const capture = async () => {
      await probe.evaluate((state, { element, kind, timeoutMs }) => state.begin(element, kind, timeoutMs), { element, kind, timeoutMs })
      await close()
      return probe.evaluate(state => state.finished)
    }
    try {
      evidence = await sampleAnimation(page, capture, clockRate)
    } finally {
      await element.dispose()
    }
  } finally {
    await probe.evaluate(state => state.stop()).catch(() => {})
    await probe.dispose()
  }

  assert(!evidence.timedOut, `Exit did not settle within ${timeoutMs}ms: ${JSON.stringify(evidence)}`)
  const firstExit = evidence.samples.findIndex(sample => sample.exiting)
  assert(firstExit >= 0, 'The browser must observe actual exiting frames, not only the final closed state')
  const exitFrames = evidence.samples.slice(firstExit).filter(sample => sample.connected)
  assert(exitFrames.length >= 2, `Insufficient painted exit frames (${exitFrames.length}); do not count an unobserved animation as passing`)
  assert(!evidence.samples.at(-1).overlayConnected && !evidence.samples.at(-1).lensConnected, 'Both overlay and material must leave the DOM')

  for (const sample of [evidence.opened, ...evidence.samples]) {
    for (const property of ['rootX', 'rootWidth', 'mainX', 'mainWidth', 'scrollX', 'scrollY', 'clientWidth']) {
      assert(Math.abs(sample[property] - evidence.before[property]) <= 1, `${property} shifted during modal lifecycle: ${JSON.stringify({ before: evidence.before, sample })}`)
    }
    assert(sample.sameWallpaper && sample.sameWallpaperAppearance, 'Opening or closing an overlay must keep the original page wallpaper and appearance')
    assert.equal(sample.wallpaperCount, evidence.before.wallpaperCount, 'An overlay must not create a replacement page wallpaper')
  }

  let lowestOpacity = 1
  let maximumRebound = 0
  for (const sample of exitFrames) {
    const opacity = kind === 'glass' ? sample.shadeOpacity : sample.backdropOpacity
    assert.equal(typeof opacity, 'number', 'Measure the dimming layer while mounted')
    maximumRebound = Math.max(maximumRebound, opacity - lowestOpacity)
    lowestOpacity = Math.min(lowestOpacity, opacity)
  }
  assert(lowestOpacity < .9, 'The sampled backdrop must visibly fade before unmounting')
  assert(maximumRebound <= .04, `Backdrop opacity rebounded during exit: ${JSON.stringify(exitFrames)}`)
  evidence.opacity = { lowestOpacity, maximumRebound }
  if (kind === 'glass') {
    for (const phase of [.5, .85, .99]) {
      assert(exitFrames.filter(sample => sample.phase === phase).length >= 2, 'Missing painted glass exit phase ' + phase)
    }
    assert.equal(evidence.before.wallpaperCount, 1, 'Glass uses one persistent page wallpaper')
    if (!drawer) {
      const last = exitFrames.at(-1)
      assert(last.contentOpacity < .9, 'The centered dialog’s contents must recede before removal')
      if (evidence.blurSupported) {
        const opacity = /opacity\(([\d.e+-]+)(%)?\)/.exec(last.lensFilter)
        assert(opacity && Number(opacity[1]) / (opacity[2] ? 100 : 1) < .9, 'The live backdrop filter must blend back into the page before unmount')
      }
    }
    for (const sample of exitFrames) {
      assert.equal(sample.lensOpacity, 1, `The glass lens must keep opacity 1 through exit: ${JSON.stringify(sample)}`)
      assert.equal(sample.backdropOpacity, 1, 'Fade the separate shade, not the parent glass compositing layer')
      assert.equal(sample.overlayBackgroundImage, 'none', 'The overlay must not repaint the page scene')
      assert.equal(sample.shadeBackgroundImage, 'none', 'The shade is a dim layer, not a replacement wallpaper')
      assert.equal(sample.overlayWallpapers, 0, 'A glass portal must not contain a second wallpaper')
      if (evidence.blurSupported) assert(sample.lensFilter && sample.lensFilter !== 'none', 'The glass material must remain active through its last mounted frame')
      assert.notEqual(sample.liveFilter, false, 'Every referenced SVG lens must still exist through the last mounted frame')
    }
  }
  await expect(dialog).not.toBeAttached()
  await expect(trigger).toBeFocused()
  return { ...evidence, clockRate, observedExitFrames: exitFrames.length, focusReturned: true }
}

try {
  const softwareGL = process.env.PLAYWRIGHT_SOFTWARE_GL === '1'
  browser = await chromium.launch({
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}),
    headless: true,
    args: ['--disable-dev-shm-usage', ...(softwareGL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])],
  })
  report.browserVersion = browser.version()
  report.graphicsConfiguration = softwareGL ? 'forced SwiftShader' : 'Chromium default'
  report.collections = Object.fromEntries(Object.entries(collections).map(([key, value]) => [key, value.ids.length]))
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: 'light', reducedMotion: 'no-preference' })
  // Keep preview-copy assertions hermetic. Never write to the desktop clipboard.
  await context.addInitScript(() => {
    let copiedText = ''
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async value => { copiedText = String(value) },
        readText: async () => copiedText,
      },
    })
  })
  page = await context.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', error => report.pageErrors.push({ suite, message: error.message }))
  page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push({ suite, message: message.text() }) })
  page.on('requestfailed', request => report.failedRequests.push({ suite, url: request.url(), error: request.failure()?.errorText }))
  page.on('request', request => networkRequests.push(request.url()))

  await check('two-collections-desktop-first-screen', async () => {
    await fresh()
    await expect(stylesNav().getByRole('button').or(stylesNav().getByRole('radio'))).toHaveCount(2)
    await expect(root()).toHaveAttribute('data-eu-accent', 'blue')
    await expect(root()).toHaveAttribute('data-eu-mode', 'light')
    const layout = await page.evaluate(() => ({
      totalCards: document.querySelectorAll('[role="article"][data-component]').length,
      visibleStages: [...document.querySelectorAll('[role="article"][data-component] > .eu-show-stage')].filter(element => {
        const rect = element.getBoundingClientRect()
        return rect.width >= 180 && Math.min(rect.bottom, innerHeight) - Math.max(rect.top, 0) >= 100
      }).map(element => element.parentElement.getAttribute('data-component')),
      globalAppShells: [...document.querySelectorAll('.eu-app-shell, .eu-app-sidebar')].filter(element => !element.closest('[role="article"][data-component]')).length,
    }))
    assert.equal(layout.totalCards, gallerySize('default'))
    assert(layout.visibleStages.length >= 3, `Three live previews must be visible on the first desktop screen: ${JSON.stringify(layout)}`)
    assert.equal(layout.globalAppShells, 0, 'The site must remain a component gallery')
    for (const id of collections.default.ids) await expect(card(id)).toBeAttached()
    await expect(card('buttons').locator('.eu-suite-stage')).toHaveCSS('border-block-width', '1px')
    await noOverflow('desktop default collection')
    await screenshot('gallery-default-light.png')
    await chooseLibrary('glass')
    for (const id of collections.glass.ids) await expect(card(id)).toBeAttached()
    await expect(card('buttons')).toHaveCount(0)
    await expect(card('glass-buttons').locator('.eu-suite-stage')).toHaveCSS('border-block-width', '0px')
    await checkGlassRows(card('glass-switch'), card('glass-tabs').getByRole('tabpanel'))
    await noOverflow('desktop glass collection')
    await screenshot('gallery-glass-light.png')
    return { ...layout, glassCards: gallerySize('glass') }
  })

  await check('catalog-suggestions-composition-and-dismissal', () => checkGallerySearch(browser, baseUrl))
  await check('dismissed-overlays-ignore-input', () => checkOverlayInput(browser, baseUrl))
  await check('linked-samples-reduce-motion', () => checkSampleMotion(browser, baseUrl))
  await check('inline-mask-and-gallery-spotlight', () => checkFocusSearch(browser, baseUrl))
  await check('search-and-theme-without-web-animations', () => checkMotionFallbacks(browser, baseUrl))
  await check('controls-without-layout-observers', () => checkObserverFallbacks(browser, baseUrl))
  await check('choice-hover-yields-to-selection', () => checkChoiceFeedback(browser, baseUrl))
  for (const skin of ['default', 'glass']) {
    for (const touch of [false, true]) {
      await check(`collections-${skin}-${touch ? 'touch' : 'keyboard'}`, () => checkCollections(browser, baseUrl, skin, touch))
      await check(`essentials-${skin}-${touch ? 'touch' : 'keyboard'}`, () => checkEssentials(browser, baseUrl, skin, touch))
    }
    await check(`collections-${skin}-civil-day`, () => checkCivilDates(browser, baseUrl, skin))
  }
  await check('navigation-focus-wheel-and-hierarchy', () => checkNavigationFeedback(browser, baseUrl))
  await check('navigation-path-pagination-and-keyboard-hints', async () => {
    for (const skin of ['default', 'glass']) {
      await fresh(320, 720, baseUrl + '#' + skin)
      const demo = card(skin === 'glass' ? 'glass-navigation' : 'navigation')
      const button = name => demo.getByRole('button', { name, exact: true })
      if (skin === 'glass') {
        const radius = await card('glass-segmented').getByRole('radio', { checked: true }).evaluate(el => getComputedStyle(el).borderRadius)
        await expect(demo.locator('.eu-pages [aria-current]')).toHaveCSS('border-radius', radius)
      }
      await search().fill('Kbd')
      await expect(cards()).toHaveCount(1)
      await search().press('Escape')
      await expect(demo.locator('kbd')).toHaveText(['Tab', 'Enter'])
      const next = button('下一页')
      const hint = demo.locator('small')
      const hintTop = () => hint.evaluate(el => el.offsetTop)
      const initialTop = await hintTop()
      const rootPosition = () => demo.locator('.eu-crumbs li:first-child > :first-child').evaluate(el => {
        const text = document.createRange()
        text.selectNodeContents(el)
        const box = text.getBoundingClientRect(), card = el.closest('[data-component]').getBoundingClientRect()
        return [Math.round(box.left - card.left), Math.round(box.top - card.top)]
      })
      const initialPath = await rootPosition()
      async function checkPager(count) {
        const pager = demo.locator('.eu-pages')
        await pager.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
        const targets = pager.locator('button')
        const rows = await targets.evaluateAll(nodes => nodes.map(node => node.offsetTop))
        assert.equal(rows.length, count)
        assert.equal(new Set(rows).size, 1)
        // Measure the resting face after the key-release spring settles.
        await expect(pager.locator('[data-dk-glass-motion]')).toHaveCount(0)
        await checkCompactTargets(targets, 34)
      }
      await checkPager(5)
      const third = button('第 3 页，共 5 页')
      await button('第 2 页，共 5 页').focus()
      await page.keyboard.press('Tab')
      await expect(third).toBeFocused()
      await expect(third).not.toHaveAttribute('aria-current')
      await expect(third.locator('.eu-page-stroke')).toHaveCSS('animation-name', 'eu-page-focus')
      await page.keyboard.press('Enter')
      await expect(third).toBeFocused()
      await expect(third).toHaveAttribute('aria-current', 'page')
      await expect(demo.getByRole('status')).toHaveText('风口第 3 / 5 张')
      await expect(demo.getByRole('status').locator('.eu-show-photo')).toHaveCSS('translate', 'none')
      for (let index = 0; index < 3; index++) await next.press('Enter')
      await expect(next).toBeFocused()
      await expect(next).toBeDisabled()
      await expect(demo.getByRole('status')).toContainText('云海')
      await button('影集').click()
      await expect(button('海岸')).toBeVisible()
      assert.deepEqual(await rootPosition(), initialPath)
      assert.equal(await hintTop(), initialTop, 'Opening the album list must not shift keyboard hints')
      await button('海岸').click()
      await expect(demo.getByRole('navigation', { name: '面包屑' })).toBeFocused()
      await expect(demo.getByRole('status')).toContainText('潮汐')
      await expect(button('上一页')).toBeDisabled()
      await checkPager(4)
      assert.deepEqual(await rootPosition(), initialPath)
      await next.press('Space')
      await expect(demo.getByRole('status')).toContainText('灯塔')
      await expect(next).toBeDisabled()
      await checkPager(4)
      // A host may switch direction without changing the document language.
      const arrows = demo.locator('.eu-pages svg, .eu-crumbs svg')
      await expect(arrows).toHaveCount(3)
      for (const dir of ['rtl', 'ltr']) {
        await demo.evaluate((el, dir) => { el.dir = dir }, dir)
        const signs = await arrows.evaluateAll(nodes => nodes.map(svg =>
          new DOMMatrixReadOnly(getComputedStyle(svg).transform).a))
        assert.deepEqual(signs, Array(3).fill(dir === 'rtl' ? -1 : 1))
      }
    }
  })
  await check('both-gallery-skeletons-loading-geometry-and-retry', () => checkGallerySkeleton(browser, baseUrl))
  await check('switch-and-segment-direction', () => checkInlineDirection(browser, baseUrl))
  await check('mouse-touch-and-mixed-input', () => checkInputCapabilities(browser, baseUrl))
  await check('compact-gallery-layout-and-skin-transition', () => checkCompactGallery(browser, baseUrl))
  await check('responsive-gallery-breakpoints-and-native-code', () => checkResponsiveGallery(browser, baseUrl))
  await check('gallery-icons-favorite-and-expand-states', () => checkGalleryIconStates(browser, baseUrl))
  await checkGalleryIcons({ browser, baseUrl, check })
  await check('gallery-contextual-icon-motion', () => checkIconVocabulary(browser, baseUrl))
  await check('gallery-detail-motion-and-sheet-slider', () => checkDetailMotion(browser, baseUrl))
  await check('search-occlusion-sheet-lens-and-selection', () => checkControlPaint(browser, baseUrl))
  await check('gallery-semantic-icon-part-motion', () => checkSemanticIconMotion(browser, baseUrl))
  await check('gallery-intro-and-guide-text-boundary', () => checkGuideTextBoundary(browser, baseUrl))
  await check('glass-physical-scope-matrix', () => checkGlassPhysicalAudit(browser, baseUrl))
  await check('glass-gesture-policy-inventory', () => checkGlassGestureInventory(browser, baseUrl))
  await check('glass-foreground-gesture-scope', () => checkGlassGestureScope(browser, baseUrl))
  await check('late-input-frame-timing', () => checkFrameTiming(browser, baseUrl))
  await check('glass-content-stays-on-moving-surfaces', () => checkGlassContentPose(browser, baseUrl))
  await check('glass-reading-preview-edge', () => checkReadingPreviewEdge(browser, baseUrl))
  await check('glass-search-and-window-drag-interruption', () => checkInterruptedDrags(browser, baseUrl))
  await check('glass-rails-material-and-short-gesture-threshold', () => checkGlassRailMaterial(browser, baseUrl))
  await check('rail-brightness-independent-of-scroll-geometry', () => checkRailBrightness(browser, baseUrl))
  await check('document-rail-controls-and-gutter', () => checkDocumentRailControl(browser, baseUrl))
  await check('document-rail-damped-position-and-adaptive-tone', () => checkDocumentRailMotion(browser, baseUrl))
  await check('nested-track-click-and-thumb-length-motion', () => checkNestedRailMotion(browser, baseUrl))
  await check('glass-switch-local-lens-and-cancellation', () => checkGlassSwitchLens(browser, baseUrl))
  await check('spotlight-wrapping-results-and-touch', () => checkSpotlightInput(browser, baseUrl))
  await check('spotlight-native-modal-presence', () => checkSpotlightPresence(browser, baseUrl))

  await check('collection-search-empty-recovery-and-hash', async () => {
    await fresh()
    const count = page.locator('.eu-suite-toolbar').getByRole('status')
    await search().fill('tAbS')
    await expect(cards()).toHaveCount(1)
    await expect(count).toHaveText('1 个组件')
    await expect(card('tabs')).toBeVisible()
    await search().fill('不存在的组件 𠮷')
    await expect(cards()).toHaveCount(0)
    await expect(count).toHaveText('0 个组件')
    await expect(page.getByRole('heading', { name: '没有找到组件', exact: true })).toBeVisible()
    await page.getByRole('button', { name: '清空搜索', exact: true }).click()
    await expect(search()).toBeFocused()
    await expect(search()).toHaveValue('')
    await expect(cards()).toHaveCount(gallerySize('default'))
    await expect(count).toHaveText(gallerySize('default') + ' 个组件')
    await search().fill('Field')
    await chooseLibrary('glass')
    await search().fill('滑块')
    await expect(cards()).toHaveCount(1)
    await expect(count).toHaveText('1 个组件')
    await expect(card('glass-slider')).toBeVisible()
    await search().fill('不存在的玻璃组件')
    await expect(cards()).toHaveCount(0)
    await expect(count).toHaveText('0 个组件')
    await expect(page.getByRole('heading', { name: '没有找到组件', exact: true })).toBeVisible()
    await page.getByRole('button', { name: '清空搜索', exact: true }).click()
    await expect(search()).toHaveValue('')
    await expect(search()).toBeFocused()
    await expect(count).toHaveText(gallerySize('glass') + ' 个组件')
    await search().fill('按钮')
    await page.getByRole('button', { name: '清空组件搜索', exact: true }).click()
    await expect(search()).toBeFocused()
    await expect(cards()).toHaveCount(gallerySize('glass'))
    await fresh(1440, 1000, baseUrl + '#glass')
    await expectSelected(libraryChoice('glass'))
    await page.evaluate(() => { location.hash = 'default' })
    await expect(root()).toHaveAttribute('data-library', 'default')
    await expect(cards()).toHaveCount(gallerySize('default'))
    await expect(page).toHaveTitle('默认风格组件库 — Ethen UI')
    return { collections: 2, counts: { default: gallerySize('default'), glass: gallerySize('glass') }, hashEntry: '#glass' }
  })

  await check('default-buttons-fields-and-selection', async () => {
    await fresh()
    const status = card('buttons').getByRole('status')
    await expect(status).toBeEmpty()
    await card('buttons').getByRole('button', { name: '试试点击', exact: true }).click()
    await expect(card('buttons').getByRole('button', { name: '处理中', exact: true })).toBeVisible()
    await expect(status).toHaveText('正在处理')
    await expect(card('buttons').getByRole('button', { name: '完成，再试一次', exact: true })).toBeVisible()
    await expect(status).toHaveText('操作完成')
    await expect(card('buttons').getByRole('button', { name: '禁用状态', exact: true })).toBeDisabled()
    const favorite = card('buttons').getByRole('button', { name: '收藏', exact: true })
    await favorite.click()
    await expect(favorite).toHaveAttribute('aria-pressed', 'true')
    await card('buttons').getByRole('button', { name: '重置收藏', exact: true }).click()
    await expect(favorite).toHaveAttribute('aria-pressed', 'false')
    const field = card('fields').getByRole('textbox', { name: '项目名称', exact: true })
    await field.fill('')
    await expect(card('fields').getByText('请输入项目名称', { exact: true })).toBeVisible()
    await expect(field).toHaveAttribute('aria-invalid', 'true')
    await field.fill('新的项目')
    await expect(field).toHaveValue('新的项目')
    await expect(card('fields').getByText('请输入项目名称', { exact: true })).not.toBeVisible()
    await expect(card('fields').getByRole('textbox', { name: '创建者', exact: true })).toHaveAttribute('readonly', '')
    const toggle = card('selection').getByLabel('桌面通知', { exact: true })
    await expect(toggle).toBeChecked()
    await card('selection').getByText('桌面通知', { exact: true }).click()
    await expect(toggle).not.toBeChecked()
    await expect(card('selection').getByLabel('自动同步', { exact: true })).toBeDisabled()
    const checkbox = card('selection').getByRole('checkbox', { name: '开发', exact: true })
    await checkbox.focus()
    await checkbox.press('Space')
    await expect(checkbox).toBeChecked()
    await expect(card('selection').getByRole('checkbox', { name: '只读', exact: true })).toBeDisabled()
  })

  await check('default-tabs-select-accordion-and-feedback', async () => {
    await fresh()
    const markers = await card('tabs').locator('.eu-show-tab-file > span').evaluateAll(elements => elements.map(el => {
      const rect = el.getBoundingClientRect()
      return [rect.width, rect.height]
    }))
    assert.equal(markers.length, 2)
    assert(markers.every(([width, height]) => width === height && width === markers[0][0]))
    const browse = card('tabs').getByRole('tab', { name: '浏览', exact: true })
    await browse.click()
    await expect(card('tabs').getByText('颜色与间距', { exact: true })).toBeVisible()
    await expect(card('tabs').getByText('组件规范', { exact: true })).not.toBeVisible()
    await browse.press('ArrowRight')
    await expect(card('tabs').getByRole('tab', { name: '收藏', exact: true })).toBeFocused()
    await expect(card('tabs').getByRole('tab', { name: '收藏', exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(card('tabs').getByText('交互细节', { exact: true })).toBeVisible()
    await card('select').getByRole('button', { name: /强调色/ }).click()
    await page.getByRole('option', { name: /松石绿/ }).click()
    await expect(card('select').getByRole('button', { name: /强调色/ })).toContainText('松石绿')
    await expect(card('select').locator('.eu-show-palette-teal')).toBeVisible()
    await card('accordion').getByRole('button', { name: '交互与动效', exact: true }).click()
    await expect(card('accordion').getByText('进入 250ms，退出 200ms；尊重减少动态效果偏好。', { exact: true })).toBeVisible()
    await card('feedback').getByRole('button', { name: '错误', exact: true }).click()
    await expect(card('feedback').getByRole('alert')).toContainText('保存失败')
    await card('feedback').getByRole('button', { name: '成功', exact: true }).click()
    await expect(card('feedback').getByRole('status')).toContainText('更改已保存')
  })

  await check('default-sliders-pointer-keyboard-and-resizable', async () => {
    await fresh()
    const slider = card('slider').getByRole('slider', { name: '音量', exact: true })
    await slider.focus()
    const beforeValue = Number(await slider.inputValue())
    await slider.press('ArrowRight')
    await expect(slider).toHaveValue(String(beforeValue + 1))
    const brightness = card('slider').getByRole('slider', { name: '亮度', exact: true })
    await brightness.focus()
    await brightness.press('ArrowLeft')
    await expect(brightness).toHaveValue('79')
    await card('slider').scrollIntoViewIfNeeded()
    const firstSlider = card('slider').locator('.slider').first()
    const thumb = await firstSlider.locator('.slider__thumb').boundingBox()
    const rail = await firstSlider.locator('.slider__track').boundingBox()
    assert(thumb && rail, 'The visible slider thumb and rail must have measurable geometry')
    await drag({ x: thumb.x + thumb.width / 2, y: thumb.y + thumb.height / 2 }, { x: rail.x + rail.width * .85, y: rail.y + rail.height / 2 })
    await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(beforeValue + 1)
    const afterDrag = Number(await slider.inputValue())
    assert(afterDrag <= 100)
    // Press inside the thumb-sized target but below the painted track.
    const targetX = rail.x + rail.width * .25
    await page.mouse.click(targetX, rail.y + rail.height / 2 + 9)
    await expect(slider).toHaveValue('25')
    await expect.poll(async () => {
      const landed = await firstSlider.locator('.slider__thumb').boundingBox()
      return Math.abs(landed.x + landed.width / 2 - targetX)
    }).toBeLessThanOrEqual(2)
    const pane = card('resizable').locator('.eu-show-resize-pane-first')
    await card('resizable').scrollIntoViewIfNeeded()
    const before = (await pane.boundingBox()).width
    const separator = card('resizable').getByRole('separator', { name: '调整演示分栏宽度', exact: true })
    await separator.focus()
    await separator.press('ArrowRight')
    await separator.press('ArrowRight')
    await expect.poll(async () => (await pane.boundingBox()).width).toBeGreaterThan(before)
    return { sliderBefore: beforeValue, sliderAfterDrag: afterDrag, leftPaneBefore: before, leftPaneAfter: (await pane.boundingBox()).width }
  })

  await check('default-popover-tooltip-and-profile-card', async () => {
    await fresh()
    const hint = card('popover').getByRole('button', { name: '悬停提示', exact: true })
    await hint.scrollIntoViewIfNeeded()
    // React Aria distinguishes pointer movement from hover caused by scrolling.
    await page.mouse.move(1, 1)
    await hint.hover()
    const onPass = await hint.evaluate(async () => {
      await new Promise(resolve => requestAnimationFrame(resolve))
      return Boolean(document.querySelector('[role="tooltip"]'))
    })
    assert.equal(onPass, false, 'Passing over the trigger must not open its tooltip')
    await page.mouse.move(1, 1)
    await hint.hover()
    await expect(page.getByRole('tooltip')).toContainText('也支持键盘聚焦')
    const trigger = card('popover').getByRole('button', { name: '点开浮层', exact: true })
    await expect(page.getByRole('tooltip').locator('[data-slot="tooltip-arrow"]')).toHaveCount(0)
    await expectHintHandoff(hint, trigger, '选择强调色', { resize: true })
    // This same pair can be placed far apart in a toolbar consumer.
    const line = hint.locator('..')
    await line.evaluate(node => { node.style.columnGap = '85px' })
    try {
      await expectHintHandoff(trigger, hint, '也支持键盘聚焦', { shared: false })
    } finally { await line.evaluate(node => node.style.removeProperty('column-gap')) }
    await page.mouse.move(1, 1)
    await expect(page.getByRole('tooltip')).not.toBeAttached()
    await trigger.focus()
    await page.keyboard.press('Shift+Tab')
    await expect(hint).toBeFocused()
    await expect(page.getByRole('tooltip')).toContainText('也支持键盘聚焦')
    await page.keyboard.press('Tab')
    await expect(trigger).toBeFocused()
    await expect(page.getByRole('tooltip')).toHaveText('选择强调色')
    await expectHintHandoff(trigger, hint, '也支持键盘聚焦', { reverseTab: true })
    await trigger.click()
    const popover = page.getByRole('dialog', { name: '选择强调色', exact: true })
    await expect(popover).toBeVisible()
    await expect(page.locator('.popover [data-slot="popover-overlay-arrow"]')).toHaveCount(0)
    await popover.getByRole('button', { name: '绿色', exact: true }).click()
    await expect(popover.getByRole('button', { name: '绿色', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Escape')
    await expect(popover).not.toBeVisible()
    await expect(trigger).toBeFocused()
    await expect(card('popover').getByRole('status')).toHaveText('当前选择：绿色')
    const heading = card('card').getByRole('heading', { name: 'Ethen', exact: true })
    await expect(heading).toHaveCSS('font-size', '21px')
    await expect(heading).toHaveCSS('font-weight', '680')
    await expect(heading).toHaveCSS('overflow-wrap', 'anywhere')
    const follow = card('card').getByRole('button', { name: '关注', exact: true })
    await follow.click()
    await expect(follow).toHaveAttribute('aria-pressed', 'true')
    await follow.press('Space')
    await expect(follow).toHaveAttribute('aria-pressed', 'false')
  })

  await check('both-collections-inspector-code-copy-and-focus', async () => {
    await fresh(320, 700)
    const copied = []
    for (const library of ['default', 'glass']) {
      await chooseLibrary(library)
      for (const id of collections[library].ids) {
        const item = card(id)
        const name = await item.locator('footer code').innerText()
        const trigger = item.getByRole('button', { name: `查看 ${name} 最小用法`, exact: true })
        await expect(trigger.locator('svg[data-eu-icon-action="code"]')).toBeVisible()
        await trigger.click()
        const dialog = inspector()
        await assertDialogFits(dialog)
        await expectSelected(detailChoice(dialog, '最小用法'))
        await expect(dialog.getByLabel(name + ' 最小用法', { exact: true })).toContainText('@ethengod/ui')
        await copyDisplayedCode(dialog)
        await assertFocusTrapped(dialog)
        await page.keyboard.press('Escape')
        await expect(dialog).not.toBeVisible()
        await expect(trigger).toBeFocused()
        copied.push(id)
      }
    }
    await chooseLibrary('default')
    const trigger = card('buttons').getByRole('button', { name: '放大 Button 预览', exact: true })
    await trigger.click()
    const dialog = inspector()
    await dialog.getByRole('button', { name: '试试点击', exact: true }).click()
    await expect(dialog.getByRole('button', { name: '完成，再试一次', exact: true })).toBeVisible()
    await detailChoice(dialog, '最小用法').click()
    await expect(dialog.locator('pre')).toContainText('ButtonExample')
    await dialog.getByRole('button', { name: '关闭组件详情', exact: true }).click()
    await expect(trigger).toBeFocused()
    await expect(card('buttons').getByRole('button', { name: '试试点击', exact: true })).toBeVisible()
    return { copied }
  })

  await check('collection-specific-usage-guides', async () => {
    await fresh()
    for (const library of ['default', 'glass']) {
      await chooseLibrary(library)
      const trigger = page.getByRole('button', { name: '接入项目', exact: true })
      await trigger.click()
      const dialog = page.getByRole('dialog', { name: collections[library].title, exact: true })
      await expect(dialog).toBeVisible()
      const code = dialog.locator('pre').last()
      await expect(code).toContainText(library === 'glass' ? "from '@ethengod/ui/glass'" : "from '@ethengod/ui'")
      await expect(code).toContainText(library === 'glass' ? "@ethengod/ui/glass.css" : "@ethengod/ui/styles.css")
      await expect(dialog.getByRole('link', { name: 'AI 接入规范', exact: true })).toHaveAttribute('href', /\/AI_INTEGRATION\.md$/)
      await copyDisplayedCode(dialog)
      await assertFocusTrapped(dialog)
      await dialog.getByRole('button', { name: '关闭使用指南', exact: true }).click()
      await expect(dialog).not.toBeVisible()
      await expect(trigger).toBeFocused()
    }
  })

  await check('default-modal-dark-portal-form-and-focus', async () => {
    await fresh()
    await page.getByRole('button', { name: '切换深色模式', exact: true }).click()
    await expect(root()).toHaveAttribute('data-eu-mode', 'dark')
    await screenshot('gallery-default-dark.png')
    const trigger = card('modal').getByRole('button', { name: '打开弹窗', exact: true })
    await trigger.click()
    const dialog = page.getByRole('dialog', { name: '新建项目', exact: true })
    await expect(dialog).toBeVisible()
    assert.equal(await dialog.evaluate(element => element.closest('[data-eu-mode]')?.getAttribute('data-eu-mode')), 'dark')
    assert.notEqual(await dialog.evaluate(element => getComputedStyle(element).backgroundColor), 'rgb(255, 255, 255)')
    await assertDialogFits(dialog)
    const name = dialog.getByRole('textbox', { name: '项目名称', exact: true })
    await name.fill('')
    await expect(dialog.getByRole('button', { name: '创建项目', exact: true })).toBeDisabled()
    await name.fill('可访问的项目')
    await assertFocusTrapped(dialog)
    await dialog.getByRole('button', { name: '创建项目', exact: true }).click()
    await expect(dialog).not.toBeVisible()
    await expect(card('modal').getByRole('status')).toHaveText('项目已创建')
    await expect(trigger).toBeFocused()
  })

  await check('default-modal-exit-backdrop-never-rebounds', async () => {
    const evidence = []
    for (const mode of ['light', 'dark']) {
      await fresh()
      if (mode === 'dark') await page.getByRole('button', { name: '切换深色模式', exact: true }).click()
      evidence.push({ mode, ...await traceOverlayExit({
        trigger: card('modal').getByRole('button', { name: '打开弹窗', exact: true }),
        dialog: page.getByRole('dialog', { name: '新建项目', exact: true }),
        kind: 'default',
        close: () => page.keyboard.press('Escape'),
      }) })
    }
    return evidence
  })

  await check('glass-ghost-button-input-states', async () => {
    for (const mode of ['light', 'dark']) {
      await fresh(1100, 820, baseUrl + '?mode=' + mode + '#glass')
      const code = card('glass-buttons').getByRole('button', { name: '查看 GlassButton 最小用法' })
      const activeFill = await code.evaluate(button => {
        const swatch = document.createElement('span')
        swatch.hidden = true
        swatch.style.backgroundColor = 'var(--dk-glass-hover-fill)'
        button.append(swatch)
        const fill = getComputedStyle(swatch).backgroundColor
        swatch.remove()
        return fill
      })
      await code.hover()
      await expect(code).toHaveCSS('background-color', activeFill)
      await page.mouse.move(0, 0)
      await expect(code).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
      await code.focus()
      await page.keyboard.down('Space')
      try { await expect(code).toHaveCSS('background-color', activeFill) }
      finally { await page.keyboard.up('Space') }
      await expect(page.getByRole('dialog')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(code).toBeFocused()
    }
    const touch = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 760 } })
    try {
      const mobile = await touch.newPage()
      await mobile.goto(baseUrl + '#glass')
      const reset = mobile.locator('[data-component="glass-buttons"]').getByRole('button', { name: '重置', exact: true })
      await reset.tap()
      await reset.evaluate(async button => {
        await new Promise(requestAnimationFrame)
        await Promise.allSettled(button.getAnimations().map(animation => animation.finished))
      })
      await expect(reset).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
    } finally { await touch.close() }
  })

  await check('button-feedback-on-quick-release', () => checkButtonFeedback(browser, baseUrl))

  await check('glass-buttons-fields-select-and-switches', async () => {
    await fresh(1440, 1000, baseUrl + '#glass')
    const buttons = card('glass-buttons')
    const status = buttons.getByRole('status')
    // Offset geometry excludes the pressed lens and its spring return.
    const layout = () => buttons.locator('.eu-lg-button-stack button').evaluateAll(nodes =>
      nodes.map(node => [node.offsetLeft, node.offsetTop, node.offsetWidth, node.offsetHeight]))
    const resting = await layout()
    assert.equal(resting.length, 5)
    await buttons.getByRole('button', { name: '添加到项目', exact: true }).click()
    await expect(buttons.getByRole('button', { name: '已添加', exact: true })).toBeVisible()
    await expect(status).toHaveText('已添加到项目')
    assert.deepEqual(await layout(), resting)
    const favorite = buttons.getByRole('button', { name: '收藏玻璃样式', exact: true })
    await favorite.click()
    await expect(favorite).toHaveAttribute('aria-pressed', 'true')
    await buttons.getByRole('button', { name: '保存更改', exact: true }).click()
    await expect(buttons.getByRole('button', { name: '已保存', exact: true })).toBeVisible()
    await expect(status).toHaveText('更改已保存')
    assert.deepEqual(await layout(), resting)
    await expect(favorite).toHaveAttribute('aria-pressed', 'true')
    await expect(buttons.getByRole('button', { name: '不可用', exact: true })).toBeDisabled()
    await buttons.getByRole('button', { name: '重置', exact: true }).click()
    await expect(status).toHaveText('已重置')
    await expect(favorite).toHaveAttribute('aria-pressed', 'false')
    await expect(buttons.getByRole('button', { name: '添加到项目', exact: true })).toBeVisible()
    await expect(buttons.getByRole('button', { name: '保存更改', exact: true })).toBeVisible()
    const name = card('glass-fields').getByRole('textbox', { name: '项目名称', exact: true })
    await name.fill('')
    await expect(name).toHaveAttribute('aria-invalid', 'true')
    await expect(card('glass-fields').getByText('请输入项目名称', { exact: true })).toBeVisible()
    await name.fill('玻璃组件项目')
    await expect(card('glass-fields').getByText('请输入项目名称', { exact: true })).not.toBeVisible()
    await expect(card('glass-fields').getByRole('textbox', { name: '工作空间', exact: true })).toHaveAttribute('readonly', '')
    const quality = card('glass-select').getByRole('combobox', { name: '导出画质', exact: true })
    await quality.selectOption('high')
    await expect(quality).toHaveValue('high')
    await expect(card('glass-select').getByText('画质与体积平衡', { exact: true })).toBeVisible()
    const wifi = card('glass-switch').getByRole('switch', { name: '无线连接', exact: true })
    await expect(wifi).toBeChecked()
    await wifi.focus()
    await wifi.press('Space')
    await expect(wifi).not.toBeChecked()
    const sync = card('glass-switch').getByRole('switch', { name: '自动同步', exact: true })
    await sync.focus()
    await sync.press('Space')
    await expect(sync).toBeChecked()
    await expect(card('glass-switch').getByRole('switch', { name: '锁定设置', exact: true })).toBeDisabled()
  })

  await check('glass-picker-anchor-and-selection', async () => {
    for (const [width, height] of [[1280, 900], [320, 700]]) {
      await fresh(width, height, baseUrl + '#glass')
      const picker = page.getByRole('combobox', { name: '正文字号' })
      const value = await picker.inputValue()
      await picker.press('Space')
      await page.keyboard.press('ArrowDown')
      await expect(picker).toHaveValue(value)
      const state = await picker.evaluate(el => {
        const option = el.selectedOptions[0]
        const menu = getComputedStyle(el, '::picker(select)')
        const above = document.activeElement.getBoundingClientRect().bottom <= el.getBoundingClientRect().top + 2
        return {
          focusMoved: document.activeElement instanceof HTMLOptionElement && document.activeElement !== option,
          mark: getComputedStyle(option, '::checkmark').content,
          selectedWeight: Number(getComputedStyle(option).fontWeight),
          focusedWeight: Number(getComputedStyle(document.activeElement).fontWeight),
          pivot: parseFloat(menu.transformOrigin.split(' ')[1]),
          edge: above ? parseFloat(menu.height) : 0,
        }
      })
      assert(state.focusMoved && state.mark === 'none' && state.selectedWeight > state.focusedWeight,
        'Distinguish the committed option from the focused option by weight without a checkmark')
      assert(Math.abs(state.pivot - state.edge) <= 1, 'Open from the edge facing the field')
      await page.keyboard.press('Escape')
      await expect(picker).toBeFocused()
      await expect(picker).toHaveValue(value)
      await picker.press('Space')
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Enter')
      await expect(picker).not.toHaveValue(value)
    }
  })

  await check('glass-popup-optics-and-reversal', async () => {
    await fresh(1226, 1180, baseUrl + '#glass')
    return checkGlassPopupPresence(page)
  })

  await check('glass-picker-alone-suspends-document-handle', async () => {
    await fresh(1226, 950, baseUrl + '#glass')
    const picker = page.locator('[data-component=glass-select] select').first()
    const rail = page.locator('.eu-document-scrollbar')
    await picker.hover()
    await expect(rail).toHaveCSS('opacity', '1')
    for (const input of ['pointer', 'keyboard']) {
      if (input === 'pointer') await picker.click()
      else await picker.press('Space')
      await expect.poll(() => picker.evaluate(node => node.matches(':open'))).toBe(true)
      await expect(rail).toHaveCSS('visibility', 'hidden')
      if (input === 'pointer') await page.keyboard.press('Escape')
      else await page.getByRole('option', { name: /高清/ }).click()
      await expect.poll(() => picker.evaluate(node => node.matches(':open'))).toBe(false)
      await expect(rail).toHaveCSS('visibility', 'visible')
      await expect(rail).toHaveCSS('opacity', '1')
      await page.keyboard.press('Tab')
    }
  })

  await check('glass-native-picker-dismisses-before-its-sheet', async () => {
    await fresh(1226, 1180, baseUrl + '#glass')
    const trigger = page.getByRole('button', { name: '版面设置', exact: true })
    await trigger.click()
    const sheet = page.getByRole('dialog', { name: '版面设置', exact: true })
    const picker = sheet.getByRole('combobox', { name: '正文行距', exact: true })
    await picker.press('Space')
    await expect.poll(() => picker.evaluate(node => node.matches(':open'))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(picker).toBeFocused()
    await expect.poll(() => picker.evaluate(node => getComputedStyle(node, '::picker(select)').display)).toBe('none')
    await expect(sheet).toBeVisible()
    await expect(page.locator('.eu-reading-sheet[data-exiting], .eu-glass-overlay[data-exiting]')).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })

  await check('glass-picker-scrollport-and-exit-edge', async () => {
    for (const above of [false, true]) {
      await fresh(320, 340, baseUrl + '#glass')
      const picker = page.getByRole('combobox', { name: '正文字号' })
      await picker.focus()
      // Exercise the shipped GlassSelect with more options than its scrollport can hold.
      await picker.evaluate((el, openAbove) => {
        for (let i = 0; i < 40; i++) el.add(new Option(`字号 ${i + 24}`, String(i + 24)))
        const box = el.getBoundingClientRect()
        const top = (innerHeight - box.height) / 2 + (openAbove ? 8 : -8)
        window.scrollTo({ top: scrollY + box.top - top, behavior: 'instant' })
      }, above)
      await picker.press('Space')
      const fits = await picker.evaluate((el, openAbove) => {
        const box = el.getBoundingClientRect()
        const room = openAbove ? box.top : innerHeight - box.bottom
        const menu = getComputedStyle(el, '::picker(select)')
        return parseFloat(menu.height) + parseFloat(menu.marginBlockStart) + parseFloat(menu.marginBlockEnd) <= room + 1
      }, above)
      assert(fits, 'The native menu and its margins must fit on the chosen side')
      await page.keyboard.press(above ? 'End' : 'Home')
      const box = await picker.boundingBox()
      await page.mouse.move(box.x + box.width / 2, above ? box.y - 24 : box.y + box.height + 24)
      await page.mouse.wheel(0, above ? -4000 : 4000)
      await expect.poll(() => picker.evaluate((el, openAbove) => {
        const focused = el.querySelector('option:focus')?.getBoundingClientRect()
        return focused && (openAbove ? focused.top > innerHeight : focused.bottom < 0)
      }, above)).toBe(true)
      await picker.evaluate(el => {
        el.addEventListener('focus', () => {
          const menu = getComputedStyle(el, '::picker(select)')
          el.exitFrame = { origin: parseFloat(menu.transformOrigin.split(' ')[1]), height: parseFloat(menu.height) }
        }, { once: true })
      })
      await page.keyboard.press('Escape')
      await expect(picker).toBeFocused()
      const exit = await picker.evaluate(el => el.exitFrame)
      assert(exit.height > 0 && Math.abs(exit.origin - (above ? exit.height : 0)) <= 1,
        'Exit towards the field even when the focused row has scrolled past it')
    }
  })

  await check('glass-picker-reduced-motion-short-list-scroll', async () => {
    await fresh(320, 700, baseUrl + '#glass')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const picker = page.getByRole('combobox', { name: '正文字号' })
    await picker.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await picker.press('Space')
    const first = picker.locator('option').first()
    const row = await first.boundingBox()
    const offset = () => picker.evaluate(el => el.options[0].getBoundingClientRect().top - el.getBoundingClientRect().top)
    const before = await offset()
    await page.mouse.move(row.x + row.width / 2, row.y + row.height / 2)
    await page.mouse.wheel(0, 800)
    await frames()
    assert(Math.abs(await offset() - before) <= 1, 'A static lens must not scroll three fitting options out of view')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(picker).toHaveValue('20')
    await expect(picker).toBeFocused()
  })

  await check('glass-slider-rounded-fill-and-system-colors', () => checkGlassSliderFill(browser, baseUrl))
  await check('glass-slider-pointer-keyboard-and-segmented-selection', async () => {
    await fresh(1440, 1000, baseUrl + '#glass')
    const slider = card('glass-slider').getByRole('slider', { name: '音量', exact: true })
    await slider.focus()
    await slider.press('ArrowRight')
    await expect(slider).toHaveValue('65')
    await card('glass-slider').getByRole('button', { name: '轻声', exact: true }).click()
    await expect(slider).toHaveValue('20')
    await card('glass-slider').scrollIntoViewIfNeeded()
    const rail = await card('glass-slider').locator('.dk-slider-rail').boundingBox()
    assert(rail, 'The glass slider rail must be measurable')
    await drag({ x: rail.x + rail.width * .2, y: rail.y + rail.height / 2 }, { x: rail.x + rail.width * .85, y: rail.y + rail.height / 2 })
    await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(75)
    const afterDrag = Number(await slider.inputValue())
    assert(afterDrag <= 100)
    await card('glass-slider').getByRole('button', { name: '日常', exact: true }).click()
    await expect(slider).toHaveValue('64')
    const group = card('glass-segmented').getByRole('radiogroup', { name: '时间范围', exact: true })
    const week = group.getByRole('radio', { name: '周', exact: true })
    await expect(week).toBeChecked()
    await week.focus()
    await week.press('ArrowRight')
    const month = group.getByRole('radio', { name: '月', exact: true })
    await expect(month).toBeFocused()
    await expect(month).toBeChecked()
    await expect(card('glass-segmented').getByRole('status')).toHaveCount(0)
    await month.press('Home')
    await expect(group.getByRole('radio', { name: '日', exact: true })).toBeFocused()
    await expect(group.getByRole('radio', { name: '日', exact: true })).toBeChecked()
    await page.keyboard.press('End')
    await expect(month).toBeChecked()
    await expect(card('glass-segmented').locator('.dk-selection-pane')).toHaveCount(1)
    await expect.poll(async () => {
      const selected = await month.boundingBox()
      const pane = await card('glass-segmented').locator('.dk-selection-pane').boundingBox()
      return selected && pane ? Math.abs(selected.x - pane.x) + Math.abs(selected.width - pane.width) : Infinity
    }).toBeLessThanOrEqual(2)
    const selectionTravel = await checkGlassSelectionTravel(group)
    return { sliderAfterDrag: afterDrag, selectionTravel }
  })

  await check('glass-material-backgrounds-surface-and-unmount-cleanup', async () => {
    await fresh(1440, 1000, baseUrl + '#glass')
    const stage = card('glass-surface')
    await stage.scrollIntoViewIfNeeded()
    const capabilities = await page.evaluate(() => ({ blur: CSS.supports('backdrop-filter', 'blur(1px)'), optics: CSS.supports('backdrop-filter', 'url("#test")') }))
    if (capabilities.optics) await expect.poll(() => stage.locator('filter[data-profile="convex-squircle"]').count()).toBeGreaterThan(0)
    const enabledFilters = await stage.locator('filter[data-profile="convex-squircle"]').count()
    const material = await stage.locator('.eu-lg-stage .dk-glass-surface').evaluate(element => ({ background: getComputedStyle(element).backgroundColor, backdropFilter: getComputedStyle(element, '::before').backdropFilter }))
    if (capabilities.blur) {
      assert.equal(material.background, 'rgba(0, 0, 0, 0)', 'The refractive surface must not be covered by an opaque background')
      assert.notEqual(material.backdropFilter, 'none', 'Glass must retain a blur or optical filter')
    }
    await expect(stage.locator('.eu-lg-surface-demo strong')).toHaveCSS('overflow-wrap', 'anywhere')
    const favorite = stage.getByRole('button', { name: '收藏 Ethen UI', exact: true })
    await expect(favorite).toHaveAttribute('aria-pressed', 'false')
    await favorite.click()
    await expect(favorite).toHaveAttribute('aria-pressed', 'true')
    await expect(favorite.locator('svg')).toHaveAttribute('fill', 'currentColor')
    await favorite.press('Space')
    await expect(favorite).toHaveAttribute('aria-pressed', 'false')
    await expect(favorite.locator('svg')).toHaveAttribute('fill', 'transparent')
    await page.getByRole('button', { name: '蓝灰背景', exact: true }).click()
    await expect(root()).toHaveAttribute('data-scene', 'ribbon')
    const wallpaper = page.locator('.eu-suite-wallpaper')
    await expect(wallpaper).toHaveCount(1)
    const initialScene = await wallpaper.evaluate(element => getComputedStyle(element).background)
    await page.getByRole('button', { name: '海蓝背景', exact: true }).click()
    await expect(root()).toHaveAttribute('data-scene', 'blue')
    await expect(page.getByRole('button', { name: '海蓝背景', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => wallpaper.evaluate(element => getComputedStyle(element).background)).not.toBe(initialScene)
    const blueScene = await wallpaper.evaluate(element => getComputedStyle(element).background)
    await page.getByRole('button', { name: '银灰背景', exact: true }).click()
    await expect(root()).toHaveAttribute('data-scene', 'neutral')
    await expect.poll(() => wallpaper.evaluate(element => getComputedStyle(element).background)).not.toBe(blueScene)
    await chooseLibrary('default')
    await expect(page.locator('.eu-glass-theme')).toHaveCount(0)
    await expect(page.locator('filter[data-profile="convex-squircle"]')).toHaveCount(0)
    await expect(page.locator('.dk-light-overlay')).toHaveCount(0)
    return { capabilities, enabledFilters, filtersAfterUnmount: 0, material }
  })

  await check('glass-dark-dialog-sheet-tooltip-and-focus', async () => {
    await fresh(1440, 1000, baseUrl + '#glass')
    await page.getByRole('button', { name: '切换深色模式', exact: true }).click()
    await expect(root()).toHaveAttribute('data-eu-mode', 'dark')
    await expectGlassThemeState('data-dk-mode', 'dark')
    await screenshot('gallery-glass-dark.png')
    const trigger = card('glass-dialog').getByRole('button', { name: '新建项目', exact: true })
    await trigger.click()
    const dialog = page.getByRole('dialog', { name: '新建项目', exact: true })
    await assertDialogFits(dialog)
    await expectGlassCloseShape(dialog)
    assert.equal(await dialog.evaluate(element => element.closest('.eu-glass-theme')?.getAttribute('data-dk-mode')), 'dark')
    await dialog.getByRole('textbox', { name: '项目名称', exact: true }).fill('新的玻璃项目')
    await dialog.getByRole('combobox', { name: '可见范围', exact: true }).selectOption('team')
    await assertFocusTrapped(dialog)
    await dialog.getByRole('button', { name: '完成', exact: true }).click()
    await expect(dialog).not.toBeVisible()
    await expect(trigger).toBeFocused()
    await trigger.click()
    await expect(dialog.getByRole('textbox', { name: '项目名称', exact: true })).toHaveValue('新的玻璃项目')
    await page.keyboard.press('Escape')
    await expect(dialog).not.toBeVisible()
    await expect(trigger).toBeFocused()
    const sheetTrigger = card('glass-sheet').getByRole('button', { name: '打开侧边面板', exact: true })
    await sheetTrigger.click()
    const sheetDialog = page.getByRole('dialog', { name: '外观与偏好', exact: true })
    const gaps = await assertFloatingSheet(page.locator('.dk-dialog[data-variant="sheet"]'))
    await expectGlassCloseShape(sheetDialog)
    assert.equal(await sheetDialog.evaluate(element => element.closest('.eu-glass-theme')?.getAttribute('data-dk-mode')), 'dark')
    await sheetDialog.getByRole('combobox', { name: '语言', exact: true }).selectOption('en')
    await expect(sheetDialog.getByRole('combobox', { name: '语言', exact: true })).toHaveValue('en')
    await assertFocusTrapped(sheetDialog)
    await sheetDialog.getByRole('button', { name: '关闭', exact: true }).click()
    await expect(sheetDialog).not.toBeVisible()
    await expect(sheetTrigger).toBeFocused()
    const info = card('glass-tooltip').getByRole('button', { name: '组件信息', exact: true })
    await info.hover()
    await expect(page.getByRole('tooltip')).toHaveText('查看组件信息')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('tooltip')).not.toBeVisible()
    await page.mouse.move(1, 1)
    const download = card('glass-tooltip').getByRole('button', { name: '下载', exact: true })
    await download.focus()
    await page.keyboard.press('Tab')
    await expect(info).toBeFocused()
    await expect(page.getByRole('tooltip')).toHaveText('查看组件信息')
    await expectHintHandoff(info, download, '下载组件示例', { reverseTab: true })
    await page.keyboard.press('Escape')
    await expect(page.getByRole('tooltip')).not.toBeAttached()
    await expect(download).toBeFocused()
    return { sheetGaps: gaps, portalMode: 'dark' }
  })

  await check('glass-tooltip-swap-blur-and-reopen', async () => {
    await fresh(1100, 820, baseUrl + '#glass')
    const tips = card('glass-tooltip')
    const info = tips.getByRole('button', { name: '组件信息', exact: true })
    const infoTip = page.getByRole('tooltip', { name: '查看组件信息', exact: true })
    // The first trigger still has DOM focus when the next hover swaps its tooltip out.
    await info.click()
    await page.mouse.move(0, 0)
    await info.hover()
    await expect(infoTip).toHaveCSS('opacity', '1')
    await expect(info).toBeFocused()
    const download = tips.getByRole('button', { name: '下载', exact: true })
    const copy = tips.getByRole('button', { name: '复制', exact: true })
    await expectHintHandoff(info, download, '下载组件示例')
    await expect(page.getByRole('tooltip', { name: '下载组件示例' })).toHaveCSS('opacity', '1')
    await expectHintHandoff(download, copy, '复制示例代码到剪贴板', { resize: true })
    await expectHintHandoff(copy, info, '查看组件信息', { shared: false })
    await card('glass-slider').getByRole('button', { name: '日常' }).click()
    await expect(page.locator('.dk-tooltip')).toHaveCount(0)
    const session = await page.context().newCDPSession(page)
    try {
      const { nodes } = await session.send('Accessibility.getFullAXTree')
      assert(!nodes.some(node => !node.ignored && node.role?.value === 'tooltip'), 'A closed tooltip remains in the accessibility tree')
    } finally { await session.detach() }
    await info.hover()
    await expect(infoTip).toHaveCSS('opacity', '1')
    await expect(info).toHaveAttribute('aria-describedby', await infoTip.getAttribute('id'))
    await page.keyboard.press('Escape')
    await expect(infoTip).toHaveCount(0)
  })

  await check('glass-modal-sheet-exit-keeps-material-and-page', async () => {
    const evidence = []
    for (const mode of ['light', 'dark']) {
      await fresh(1440, 1000, baseUrl + '#glass')
      if (mode === 'dark') await page.getByRole('button', { name: '切换深色模式', exact: true }).click()
      for (const [id, triggerName, title] of [
        ['glass-dialog', '新建项目', '新建项目'],
        ['glass-sheet', '打开侧边面板', '外观与偏好'],
      ]) {
        evidence.push({ mode, component: id, ...await traceOverlayExit({
          trigger: card(id).getByRole('button', { name: triggerName, exact: true }),
          dialog: page.getByRole('dialog', { name: title, exact: true }),
          kind: 'glass',
          drawer: id === 'glass-sheet',
          close: () => page.keyboard.press('Escape'),
        }) })
      }
    }
    return evidence
  })

  await check('glass-inspector-material-and-text-exit', async () => {
    await fresh(1226, 1200, baseUrl + '#glass')
    return checkGlassInspectorLayers(page)
  })

  await check('glass-inspector-nested-dialog-covers-viewport-and-restores-focus', async () => {
    await fresh(1440, 1000, baseUrl + '#glass')
    const cardTrigger = card('glass-dialog').getByRole('button', { name: '放大 GlassDialog 预览', exact: true })
    await cardTrigger.click()
    // The outer dialog becomes aria-hidden while its child is open, but must stay mounted.
    const outer = page.getByRole('dialog', { name: '模态弹窗', exact: true, includeHidden: true })
    await assertDialogFits(outer)
    const nestedTrigger = outer.getByRole('button', { name: '新建项目', exact: true })
    await nestedTrigger.click()
    const nested = page.getByRole('dialog', { name: '新建项目', exact: true })
    await assertDialogFits(nested)
    await expect(page.locator('.eu-glass-overlay')).toHaveCount(2)
    await frames()
    await expect.poll(() => nested.evaluate(element =>
      !element.closest('.eu-glass-overlay')?.hasAttribute('data-entering')
      && !element.closest('.dk-dialog')?.hasAttribute('data-entering'))).toBe(true)
    const geometry = await nested.evaluate(element => {
      const overlay = element.closest('.eu-glass-overlay')
      if (!overlay) throw new Error('Nested dialog must have its own overlay')
      const rect = overlay.getBoundingClientRect()
      const scene = document.querySelector('.eu-suite-wallpaper').getBoundingClientRect()
      return {
        x: rect.x, y: rect.y, width: rect.width, height: rect.height,
        viewportWidth: innerWidth, viewportHeight: innerHeight,
        sceneRight: scene.right, sceneLeft: scene.left,
        coversEdge: overlay.contains(document.elementFromPoint(scene.right - 1, scene.height / 2)),
        mode: element.closest('.eu-glass-theme')?.getAttribute('data-dk-mode'),
      }
    })
    assert(Math.abs(geometry.x) <= 1 && Math.abs(geometry.y) <= 1, `Nested backdrop must start at the viewport origin: ${JSON.stringify(geometry)}`)
    // A classic scrollbar gutter may reserve space at the right; an inspector-sized containing block is never acceptable.
    assert(Math.abs(geometry.width - (geometry.sceneRight - geometry.sceneLeft)) <= 1 && geometry.coversEdge, `Nested backdrop must cover the fixed page scene and receive hits at its edge: ${JSON.stringify(geometry)}`)
    assert(Math.abs(geometry.height - geometry.viewportHeight) <= 1, `Nested backdrop must span the viewport height: ${JSON.stringify(geometry)}`)
    assert.equal(geometry.mode, await root().getAttribute('data-eu-mode'), 'Moving the portal must preserve the active glass theme')
    const outerElement = await outer.elementHandle()
    assert(outerElement, 'The inspector must remain mounted beneath the nested overlay')
    try {
      assert(await nested.evaluate((element, outerElement) => !outerElement.contains(element.closest('.eu-glass-overlay')), outerElement), 'A nested backdrop must escape the inspector material and transform')
    } finally { await outerElement.dispose() }
    await assertFocusTrapped(nested)
    await page.keyboard.press('Escape')
    await expect(nested).not.toBeAttached()
    await expect(page.locator('.eu-glass-overlay')).toHaveCount(1)
    await expect(outer).toBeVisible()
    await expect(nestedTrigger).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(outer).not.toBeAttached()
    await expect(page.locator('.eu-glass-overlay')).toHaveCount(0)
    await expect(cardTrigger).toBeFocused()
    return { geometry, nestedFocusReturned: true, outerSurvivedFirstEscape: true, cardFocusReturned: true }
  })

  await check('theme-switch-with-an-open-dialog', async () => {
    for (const library of ['default', 'glass']) {
      await fresh(1226, 1200, baseUrl + '?mode=system#' + library)
      const trigger = page.getByRole('button', { name: '阅读预览', exact: true })
      await trigger.click()
      const dialog = page.getByRole('dialog', { name: '阅读预览', exact: true })
      const handle = await dialog.elementHandle()
      try {
        await sampleAnimation(page, async () => {
          await page.emulateMedia({ colorScheme: 'dark' })
          await expect(root()).toHaveAttribute('data-eu-mode', 'dark')
          assert(await handle.evaluate(node => node.isConnected && node.contains(document.activeElement)),
            'Switching system appearance preserves the open dialog and its focus')
          if (await page.evaluate(() => !!document.startViewTransition)) {
            const reveal = await page.waitForFunction(() => document.getAnimations().find(
              animation => animation.playState === 'running' && animation.effect?.pseudoElement === '::view-transition-old(root)'))
            try {
              await reveal.evaluate(animation => { animation.currentTime = animation.effect.getTiming().duration / 2 })
              await page.emulateMedia({ colorScheme: 'light' })
              await expect.poll(() => reveal.evaluate(animation => animation.playbackRate)).toBe(-1)
              await page.emulateMedia({ colorScheme: 'dark' })
              await expect.poll(() => reveal.evaluate(animation => animation.playbackRate)).toBe(1)
            } finally { await reveal.dispose() }
          }
          await page.keyboard.press('Escape')
        }, .03)
        await expect(dialog).not.toBeAttached()
        await expect(trigger).toBeFocused()
      } finally { await handle.dispose() }
    }
  })

  await check('both-collections-and-samples-default-to-dark', async () => {
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
    for (const entry of [baseUrl, pathToFileURL(offlinePath).href]) {
      for (const library of ['default', 'glass']) {
        await page.goto('about:blank')
        await page.goto(entry + '#' + library)
        await expect(root()).toHaveAttribute('data-library', library)
        await expect(root()).toHaveAttribute('data-eu-mode', 'dark')
        await expect(page.locator('html')).toHaveAttribute('data-eu-entry-mode', 'dark')
        if (library === 'glass') await expectGlassThemeState('data-dk-mode', 'dark')
        const sample = page.getByRole('link', { name: '交互样板', exact: true })
        assert.equal(new URL(await sample.getAttribute('href'), page.url()).searchParams.get('mode'), null)
        await page.getByRole('button', { name: '切换浅色模式', exact: true }).click()
        await expect(root()).toHaveAttribute('data-eu-mode', 'light')
        assert.equal(new URL(await sample.getAttribute('href'), page.url()).searchParams.get('mode'), 'light')
        await fontsReady()
        await sample.click()
        const album = page.locator('.eu-proof-root')
        await expect(album).toHaveAttribute('data-library', library)
        await expect(album).toHaveAttribute('data-eu-mode', 'light')
        await expect(page.locator('html')).toHaveAttribute('data-eu-entry-mode', 'light')
        await fontsReady()
        await page.goto(entry + '?sample#' + library)
        await expect(album).toHaveAttribute('data-library', library)
        await expect(album).toHaveAttribute('data-eu-mode', 'dark')
        await expect(page.locator('html')).toHaveAttribute('data-eu-entry-mode', 'dark')
        await fontsReady()
      }
    }
  })

  await check('system-theme-propagates-to-both-collections', async () => {
    await fresh(1440, 1000, baseUrl + '?mode=system')
    await expect(page.getByRole('button', { name: '跟随系统主题', exact: true })).toHaveCount(0)
    await page.emulateMedia({ colorScheme: 'dark' })
    await expect(root()).toHaveAttribute('data-eu-mode', 'dark')
    await chooseLibrary('glass')
    await expectGlassThemeState('data-dk-mode', 'dark')
    await page.emulateMedia({ colorScheme: 'light' })
    await expect(root()).toHaveAttribute('data-eu-mode', 'light')
    await expectGlassThemeState('data-dk-mode', 'light')
    await page.getByRole('button', { name: '切换深色模式', exact: true }).click()
    await expect(page.getByRole('button', { name: '跟随系统主题', exact: true })).toHaveCount(0)
    await expect(root()).toHaveAttribute('data-eu-mode', 'dark')
    await chooseLibrary('default')
    await expect(root()).toHaveAttribute('data-eu-mode', 'dark')
  })

  await check('manual-and-system-reduced-motion-retain-usable-controls', async () => {
    await fresh()
    await setReducedMotion(true)
    await expect(root()).toHaveAttribute('data-reduce-motion', 'true')
    const defaultTiming = await assertMotionStopped(card('buttons').getByRole('button', { name: '试试点击', exact: true }))
    await chooseLibrary('glass')
    await expectGlassThemeState('data-eu-glass-reduced', 'true')
    await expect(page.locator('filter[data-profile="convex-squircle"]')).toHaveCount(0)
    await card('glass-surface').scrollIntoViewIfNeeded()
    const blurSupported = await page.evaluate(() => CSS.supports('backdrop-filter', 'blur(1px)'))
    if (blurSupported) assert.match(await card('glass-surface').locator('.eu-lg-stage .dk-glass-surface').evaluate(element => getComputedStyle(element, '::before').backdropFilter), /blur\(/, 'Static glass must remain when motion is reduced')
    const glassTiming = await assertMotionStopped(card('glass-buttons').getByRole('button', { name: '添加到项目', exact: true }))
    await setReducedMotion(false)
    await expect(root()).not.toHaveAttribute('data-reduce-motion', 'true')
    await expect(page.locator('.eu-glass-theme[data-eu-glass-reduced="true"]')).toHaveCount(0)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(root()).toHaveAttribute('data-reduce-motion', 'true')
    await expectGlassThemeState('data-eu-glass-reduced', 'true')
    await expect(page.locator('filter[data-profile="convex-squircle"]')).toHaveCount(0)
    const week = card('glass-segmented').getByRole('radio', { name: '周', exact: true })
    await week.focus()
    await week.press('ArrowRight')
    await expect(card('glass-segmented').getByRole('radio', { name: '月', exact: true })).toBeChecked()
    await card('glass-slider').getByRole('button', { name: '沉浸', exact: true }).click()
    await expect(card('glass-slider').getByRole('slider', { name: '音量', exact: true })).toHaveValue('90')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect(root()).not.toHaveAttribute('data-reduce-motion', 'true')
    return { defaultTiming, glassTiming, staticGlassRetained: blurSupported }
  })

  await check('narrow-touch-search-and-large-text-controls', () => checkNarrowControls(browser, baseUrl))

  for (const width of [390, 320]) {
    await check(`mobile-${width}-both-collections-inspector-and-floating-sheet`, async () => {
      await fresh(width, 844)
      const measurements = []
      for (const library of ['default', 'glass']) {
        await chooseLibrary(library)
        const result = await noOverflow(`${width} ${library}`)
        measurements.push({ library, viewport: result.viewport, document: result.document })
        await screenshot(`gallery-mobile-${width}-${library}.png`)
      }
      await chooseLibrary('default')
      await page.getByRole('button', { name: '切换深色模式', exact: true }).click()
      const trigger = card('buttons').getByRole('button', { name: '查看 Button 最小用法', exact: true })
      await trigger.click()
      const dialog = inspector()
      const dimensions = await assertDialogFits(dialog)
      assert.equal(await dialog.evaluate(element => element.closest('[data-eu-mode]')?.getAttribute('data-eu-mode')), 'dark')
      await expect(dialog.locator('pre')).toContainText('ButtonExample')
      await noOverflow(`${width} code inspector`)
      await detailChoice(dialog, '效果预览').click()
      await dialog.getByRole('button', { name: '试试点击', exact: true }).click()
      await expect(dialog.getByRole('button', { name: '完成，再试一次', exact: true })).toBeVisible()
      await noOverflow(`${width} enlarged preview`)
      await screenshot(`gallery-mobile-${width}-inspector.png`)
      await dialog.getByRole('button', { name: '关闭组件详情', exact: true }).click()
      await expect(trigger).toBeFocused()
      await chooseLibrary('glass')
      const sheetTrigger = card('glass-sheet').getByRole('button', { name: '打开侧边面板', exact: true })
      await sheetTrigger.click()
      const sheetDialog = page.getByRole('dialog', { name: '外观与偏好', exact: true })
      const sheetGaps = await assertFloatingSheet(page.locator('.dk-dialog[data-variant="sheet"]'))
      assert.equal(await sheetDialog.evaluate(element => element.closest('.eu-glass-theme')?.getAttribute('data-dk-mode')), 'dark')
      await noOverflow(`${width} floating glass sheet`)
      await screenshot(`gallery-mobile-${width}-sheet.png`)
      await sheetDialog.getByRole('button', { name: '关闭', exact: true }).click()
      await expect(sheetTrigger).toBeFocused()
      await search().fill('不存在的演示')
      await expect(page.getByRole('heading', { name: '没有找到组件', exact: true })).toBeVisible()
      await page.getByRole('button', { name: '清空组件搜索', exact: true }).click()
      await expect(search()).toBeFocused()
      await expect(cards()).toHaveCount(gallerySize('glass'))
      await noOverflow(`${width} recovered search`)
      return { measurements, dialog: dimensions, sheetGaps }
    })
  }

  await check('standalone-file-both-collections-and-interactions', async () => {
    const requestsBefore = networkRequests.length
    await fresh(1440, 1000, pathToFileURL(offlinePath).href)
    for (const library of ['default', 'glass']) await chooseLibrary(library)
    await search().fill('GlassSlider')
    await expect(cards()).toHaveCount(1)
    await card('glass-slider').getByRole('button', { name: '轻声', exact: true }).click()
    await expect(card('glass-slider').getByRole('slider', { name: '音量', exact: true })).toHaveValue('20')
    const trigger = card('glass-slider').getByRole('button', { name: '查看 GlassSlider 最小用法', exact: true })
    await trigger.click()
    await expect(inspector().locator('pre')).toContainText("@ethengod/ui/glass.css")
    await inspector().getByRole('button', { name: '关闭组件详情', exact: true }).click()
    await expect(trigger).toBeFocused()
    await page.getByRole('button', { name: '切换深色模式', exact: true }).click()
    await expect(root()).toHaveAttribute('data-eu-mode', 'dark')
    await expect(card('glass-slider').locator('.eu-glass-theme')).toHaveAttribute('data-dk-mode', 'dark')
    await chooseLibrary('default')
    await card('buttons').getByRole('button', { name: '收藏', exact: true }).click()
    await expect(card('buttons').getByRole('button', { name: '收藏', exact: true })).toHaveAttribute('aria-pressed', 'true')
    const networkDependencies = networkRequests.slice(requestsBefore).filter(url => /^https?:/.test(url))
    assert.deepEqual(networkDependencies, [], 'The offline file must not request network assets')
    return { protocol: 'file:', collections: 2, externalRequests: networkDependencies.length }
  })

  await check('component-states-and-touch-close-targets', async () => {
    const touch = await browser.newPage({ viewport: { width: 320, height: 700 }, hasTouch: true, reducedMotion: 'reduce' })
    const evidence = []
    try {
      for (const library of ['default', 'glass']) {
        await touch.goto(baseUrl + '?mode=dark#' + library)
        await expect(touch.locator('[data-component]')).toHaveCount(collections[library].ids.length)
        if (library === 'default') {
          const label = touch.locator('[data-component="selection"] .switch[data-disabled] .eu-toggle-field__label')
          const opacity = await label.evaluate(node => {
            let alpha = 1
            for (let el = node; el; el = el.parentElement) alpha *= Number(getComputedStyle(el).opacity)
            return alpha
          })
          assert.equal(opacity, 1, 'Disabled caption uses the muted ink without stacked opacity')
          const feedback = touch.locator('[data-component="feedback"]')
          await feedback.getByRole('button', { name: '提醒', exact: true }).click()
          const ink = el => getComputedStyle(el).color
          assert.equal(await feedback.locator('.eu-notice__icon').evaluate(ink),
            await feedback.locator('.eu-status-badge[data-tone="warning"]').evaluate(ink))
        } else {
          const field = touch.locator('[data-component="glass-select"] .dk-field')
          const font = el => parseFloat(getComputedStyle(el).fontSize)
          assert(await field.locator('label').evaluate(font) > await field.locator('.dk-muted').evaluate(font))
        }
        const trigger = touch.getByRole('button', { name: '版面设置', exact: true })
        const sheet = touch.getByRole('dialog', { name: '版面设置' })
        const close = sheet.getByRole('button', { name: '关闭版面设置' })
        for (const edge of [[-21, 0], [21, 0], [0, -21], [0, 21]]) {
          await trigger.tap()
          await close.tap({ trial: true })
          const point = await close.evaluate((button, [dx, dy]) => {
            const rect = button.getBoundingClientRect()
            const heading = button.closest('[role="dialog"]').querySelector('h2')
            const lineCenter = heading.getBoundingClientRect().top + parseFloat(getComputedStyle(heading).lineHeight) / 2
            const centerY = rect.y + rect.height / 2, x = rect.x + rect.width / 2 + dx, y = centerY + dy
            return { x, y, aligned: Math.abs(centerY - lineCenter) <= 1, hit: button.contains(document.elementFromPoint(x, y)) }
          }, edge)
          assert(point.aligned && point.hit, library + ' close target missed at ' + edge)
          // A pressed transform can change the release target after a successful hit test.
          await touch.touchscreen.tap(point.x, point.y)
          await expect(sheet).toHaveCount(0)
          await expect(trigger).toBeFocused()
          evidence.push({ library, edge, aligned: point.aligned, edgeTapClosed: true })
        }
      }
    } finally { await touch.close() }
    return evidence
  })

  await check('glass-only-restored-pointer-light', async () => {
    await fresh(1226, 1180, baseUrl + '#default')
    await page.getByRole('textbox', { name: '文档标题' }).hover()
    await expect(page.locator('.eu-scene-light,.dk-light-overlay,.dk-material-light')).toHaveCount(0)
    const loadedGlass = await page.evaluate(() => performance.getEntriesByType('resource').some(
      entry => /assets\/(?:glass|glass-collection|glass-skin)-/.test(new URL(entry.name).pathname)))
    assert.equal(loadedGlass, false, 'A direct default visit must not fetch glass assets')
    await fresh(1226, 1200, baseUrl + '?mode=dark#glass')
    const result = await checkGlassPointerLight(page)
    const darkInk = await checkPressedGlassInk(page)
    await fresh(1226, 1200, baseUrl + '?mode=light#glass')
    const lightInk = await checkPressedGlassInk(page)
    return { ...result, darkInk, lightInk }
  })

  await checkSamples({ page, baseUrl, offlineUrl: pathToFileURL(offlinePath).href, check, screenshot, traceOverlayExit,
    assertFloatingSheet, assertFocusTrapped, assertDialogFits, noOverflow, copyDisplayedCode })

  await checkReading({ page, baseUrl, offlineUrl: pathToFileURL(offlinePath).href, fresh, check, screenshot,
    traceOverlayExit, assertFloatingSheet, assertFocusTrapped, assertDialogFits, noOverflow })
  await checkAnnotatedShell({ page, baseUrl, check, fresh })

  await checkAlbumSurfaces({ page, baseUrl, check, screenshot })

  await check('no-browser-runtime-errors', async () => {
    assert.deepEqual(report.pageErrors, [], 'Page exceptions must be resolved')
    assert.deepEqual(report.consoleErrors, [], 'Console errors must be resolved')
    assert.deepEqual(report.failedRequests, [], 'Production and offline galleries must not have failed requests')
  })
} catch (error) {
  report.checks.push({ name: suite, passed: false, error: error.stack ?? String(error) })
  console.error(error)
} finally {
  if (browser) await browser.close()
  await new Promise(accept => server.close(accept))
  report.finishedAt = new Date().toISOString()
  report.summary = { total: report.checks.length, passed: report.checks.filter(check => check.passed).length, failed: report.checks.filter(check => !check.passed).length }
  writeFileSync(join(artifactRoot, 'browser-check.json'), JSON.stringify(report, null, 2) + '\n')
  console.log(JSON.stringify(report.summary))
  if (report.summary.failed) process.exitCode = 1
}
