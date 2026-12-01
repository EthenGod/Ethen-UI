// Run from this checkout. The URL must serve the production out/ of SOURCE.
// node scripts/design-motion-replay.mjs before|after URL REVISION [SOURCE]
// node scripts/design-motion-replay.mjs report
// node scripts/design-motion-replay.mjs check URL [SOURCE]
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium } from '@playwright/test'
import { scenes } from './design-motion-replay-cases.mjs'
import { settledFrame } from './design-screenshot.mjs'

const baseline = '255d6e38f36bd20be7e8c9bb14a606164d41c9e4'
const evidence = resolve('artifacts/motion-review')
const rate = 60
const digest = data => createHash('sha256').update(data).digest('hex')
const [phase, url, expected, checkout = '.'] = process.argv.slice(2)

function sourceRevision(source, ref) {
  return execFileSync('git', ['-c', 'safe.directory=' + source.replaceAll('\\', '/'), '-C', source,
    'rev-parse', '--verify', ref + '^{commit}'], { encoding: 'utf8' }).trim()
}

async function verifyBuild(browser, origin, source) {
  const page = await browser.newPage()
  const entries = {}
  try {
    for (const name of ['index.html', 'review/index.html']) {
      const response = await page.goto(new URL(name, origin).href)
      assert.equal(response.status(), 200)
      entries[name] = digest(await response.body())
      assert.equal(entries[name], digest(readFileSync(join(source, 'out', name))), name + ' must match the served build')
    }
  } finally { await page.close() }
  return entries
}

async function cropBox(scene, crop) {
  if (!crop) return { x: 0, y: 0, ...scene.viewport }
  const rect = await crop.target.boundingBox()
  assert(rect)
  const offset = (start, extent, clip, limit) =>
    Math.max(0, Math.min(limit - clip, Math.floor((start + (extent - clip) / 2) / 2) * 2))
  return { x: offset(rect.x, rect.width, crop.width, scene.viewport.width),
    y: offset(rect.y, rect.height, crop.height, scene.viewport.height), width: crop.width, height: crop.height }
}

async function record(page, session, scenario) {
  const frames = []
  session.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    frames.push({ epoch: metadata.timestamp * 1000, data: Buffer.from(data, 'base64') })
    void session.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
  })
  // A fully static or reduced scene need not invalidate its first compositor frame.
  const initial = await page.screenshot({ type: 'jpeg', quality: 90, caret: 'initial' })
  await session.send('Page.startScreencast', { format: 'jpeg', quality: 90, everyNthFrame: 1 })
  const start = await page.evaluate(() => {
    const input = []
    const log = e => input.push({ epoch: performance.timeOrigin + e.timeStamp, type: e.type })
    for (const type of ['keydown', 'click', 'input', 'change']) document.addEventListener(type, log, true)
    window.__euReplayInput = input
    return performance.timeOrigin + performance.now()
  })
  const clock = performance.now()
  const actions = []
  for (const [time, name, perform] of scenario.steps) {
    await wait(Math.max(0, time - (performance.now() - clock)))
    const marker = await page.evaluate(() => ({ epoch: performance.timeOrigin + performance.now(), count: window.__euReplayInput.length }))
    await perform()
    const event = await page.evaluate(index => window.__euReplayInput[index], marker.count)
    actions.push({ name, time: Math.round((event?.epoch ?? marker.epoch) - start) })
  }
  // Hold the final result for comparison, including actions delayed by input readiness.
  const duration = Math.max(scenario.steps.at(-1)[0], actions.at(-1).time) + (scenario.tail ?? 520)
  await wait(Math.max(0, duration - (performance.now() - clock)))
  await session.send('Page.stopScreencast')
  const outcome = await scenario.verify()
  const samples = [{ time: 0, data: initial }]
  for (const { epoch, data } of frames) {
    const time = Math.round(epoch - start)
    if (time >= 0 && time <= duration && time >= samples.at(-1).time) samples.push({ time, data })
  }
  assert(samples.length >= 3, 'Missing time-stamped compositor updates')
  assert(new Set(samples.map(frame => digest(frame.data))).size >= 3, 'The recording did not show the action')
  return { samples, duration, actions, outcome }
}

async function encode(file, clip, samples, duration) {
  const { width, height, x, y } = clip
  const child = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe',
    '-vcodec', 'mjpeg', '-framerate', String(rate), '-i', 'pipe:0', '-an', '-vf', `crop=${width}:${height}:${x}:${y}`,
    '-c:v', 'libx264', '-preset', 'fast', '-threads', '2', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file],
  { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true })
  let stderr = ''
  child.stderr.on('data', bytes => { stderr += bytes })
  const done = new Promise((resolveDone, reject) => {
    child.once('error', reject)
    child.once('close', code => code === 0 ? resolveDone() : reject(new Error(stderr || 'ffmpeg exited with ' + code)))
  })
  // At each video tick display the most recent real frame. A static picture holds its original duration.
  let i = 0
  const chunks = []
  for (let tick = 0; tick * 1000 / rate < duration; tick++) {
    while (i + 1 < samples.length && samples[i + 1].time <= tick * 1000 / rate) i++
    chunks.push(samples[i].data)
  }
  child.stdin.on('error', () => {}) // The process exit provides the encoder diagnostic.
  child.stdin.end(Buffer.concat(chunks))
  await done
}

async function capture() {
  assert(url && expected, 'Supply the production URL, source revision and optional checkout path')
  const source = resolve(checkout), origin = new URL(url)
  const revision = sourceRevision(source, 'HEAD')
  assert.equal(revision, sourceRevision(source, expected))
  if (phase === 'before') assert.equal(revision, baseline)
  else assert.notEqual(revision, baseline)
  const dir = join(evidence, phase)
  mkdirSync(dir, { recursive: true })
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    ignoreDefaultArgs: ['--hide-scrollbars'] })
  const clips = {}, errors = []
  try {
    const entries = await verifyBuild(browser, origin, source)
    for (const scene of scenes) {
      const context = await browser.newContext({ viewport: scene.viewport, deviceScaleFactor: 1, colorScheme: scene.theme,
        hasTouch: scene.viewport.width === 320, reducedMotion: scene.reduced ? 'reduce' : 'no-preference' })
      try {
        const page = await context.newPage()
        page.setDefaultTimeout(5500)
        page.on('pageerror', err => errors.push(scene.id + ': ' + err.message))
        await page.goto(new URL(scene.route, origin).href, { waitUntil: 'networkidle' })
        const scenario = await scene.prepare(page)
        await settledFrame(page)
        const clip = await cropBox(scene, scenario.crop)
        const session = await context.newCDPSession(page)
        const { samples, duration, actions, outcome } = await record(page, session, scenario)
        const file = scene.id + '.mp4'
        await encode(join(dir, file), clip, samples, duration)
        clips[scene.id] = { file, sha256: digest(readFileSync(join(dir, file))), clip, viewport: scene.viewport,
          route: scene.route, reduced: Boolean(scene.reduced), theme: scene.theme, duration,
          actions, outcome, frameTimes: samples.map(f => f.time) }
        console.log(phase, scene.id, samples.length, 'source frames,', duration, 'ms')
      } finally { await context.close() }
    }
    assert.deepEqual(errors, [])
    assert.equal(sourceRevision(source, 'HEAD'), revision)
    assert.deepEqual(await verifyBuild(browser, origin, source), entries)
    writeFileSync(join(dir, 'capture.json'), JSON.stringify({ revision, browser: browser.version(), entries, rate, clips }, null, 2) + '\n')
  } finally { await browser.close() }
}

async function checkPlayer() {
  assert(url, 'Supply the local production preview URL')
  const source = resolve(expected || '.')
  const entries = [
    ['http', new URL('motion-review/', url).href, { width: 1120, height: 760 }],
    ['file', pathToFileURL(join(source, 'out/motion-review/index.html')).href, { width: 320, height: 700 }],
  ]
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    ignoreDefaultArgs: ['--hide-scrollbars'] })
  try {
    for (const [scheme, href, viewport] of entries) {
      const context = await browser.newContext({ viewport, offline: scheme === 'file', reducedMotion: 'reduce' })
      try {
        const page = await context.newPage(), errors = []
        page.on('pageerror', err => errors.push(err.message))
        await page.goto(href + '#glass-sheet')
        for (const scene of scenes) {
          await page.locator('#scene').selectOption(scene.id)
          await page.waitForFunction(id => Array.from(document.querySelectorAll('video')).every(v =>
            v.currentSrc.endsWith('/' + id + '.mp4') && v.readyState >= 2 && v.paused && v.videoWidth > 0), scene.id)
          assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1))
        }
        await page.locator('details > summary').click()
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1))
        await page.locator('#speed').selectOption('0.25')
        await page.getByRole('button', { name: '从头重播' }).click()
        await page.waitForFunction(() => Array.from(document.querySelectorAll('video')).every(v =>
          v.playbackRate === .25 && v.currentTime > .06 && !v.paused))
        await page.getByRole('button', { name: '暂停' }).click()
        assert(await page.locator('video').evaluateAll(elements => elements.every(v => v.paused)))
        const timeline = page.locator('#timeline')
        const stopped = Number(await timeline.inputValue())
        await page.getByRole('button', { name: '下一帧' }).click()
        const next = Number(await timeline.inputValue())
        assert(next > stopped, 'Stepping forward must advance the shared timeline')
        await page.getByRole('button', { name: '上一帧' }).click()
        assert(Number(await timeline.inputValue()) < next)
        assert.deepEqual(errors, [])
        console.log(scheme, scenes.length, 'pairs decoded; replay, quarter-speed, pause and frame stepping passed')
      } finally { await context.close() }
    }
  } finally { await browser.close() }
}

if (phase === 'check') await checkPlayer()
else if (phase === 'report') {
  const { generateReport } = await import('./design-motion-replay-page.mjs')
  generateReport(evidence, baseline)
} else if (phase === 'before' || phase === 'after') await capture()
else throw new Error('Expected before, after, report or check')
