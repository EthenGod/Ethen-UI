import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

// Seek the actual painted length transition without racing the CI compositor.
async function lengthFrame(p, rail, view, horizontal) {
  const handle = rail.locator('.eu-scroll-thumb')
  const read = () => handle.evaluate(el => parseFloat(getComputedStyle(el, '::before').getPropertyValue(
    el.dataset.orientation === 'horizontal' ? 'width' : 'height')))
  const before = await read()
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Animation.enable')
  await cdp.send('Animation.setPlaybackRate', { playbackRate: .01 })
  await view.evaluate((el, horizontal) => {
    const spacer = document.createElement('span')
    spacer.dataset.scrollLengthFixture = ''
    spacer.style.cssText = horizontal
      ? 'display:inline-block;width:' + (el.scrollWidth + 650) + 'px;height:1px'
      : 'display:block;height:650px;width:1px'
    el.append(spacer)
  }, horizontal)
  const frame = await handle.evaluate(async el => {
    let animation
    for (let i = 0; i < 100; i++) {
      await new Promise(requestAnimationFrame)
      getComputedStyle(el, '::before').opacity
      animation = el.getAnimations().find(a => a.transitionProperty === '--eu-thumb-length')
      if (animation) break
    }
    if (!animation) throw Error('No thumb length transition')
    animation.pause()
    await animation.ready
    const { duration } = animation.effect.getTiming()
    const frames = animation.effect.getKeyframes()
    animation.currentTime = duration / 2
    const css = getComputedStyle(el, '::before')
    const middle = parseFloat(el.dataset.orientation === 'horizontal' ? css.width : css.height)
    const target = parseFloat(frames.at(-1)['--eu-thumb-length'])
    animation.finish()
    return { middle, target, duration }
  })
  assert(frame.target < frame.middle && frame.middle < before, JSON.stringify({ before, ...frame }))
  assert(Math.abs(await read() - frame.target) < .4)
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 })
  await cdp.detach()
  await view.locator('[data-scroll-length-fixture]').evaluate(e => e.remove())
  return { before, ...frame }
}

async function trackClick(p, rail, view, horizontal, reduced) {
  const scroll = () => view.evaluate((el,h) => h ? el.scrollLeft : el.scrollTop, horizontal)
  await view.evaluate((el,h) => { if(h) el.scrollLeft = 0; else el.scrollTop = 0 }, horizontal)
  const origin = await scroll()
  assert(Math.abs(origin) < 1)
  await expect.poll(() => rail.evaluate((r,h) => {
    const b = r.getBoundingClientRect()
    const target = document.elementFromPoint(h ? b.right-6 : b.x+b.width/2, h ? b.y+b.height/2 : b.bottom-6)
    return target === r
  }, horizontal)).toBe(true)
  const box = await rail.boundingBox()
  await rail.evaluate((el,h) => el.addEventListener('pointerdown', () => {
    const view = el.parentElement.querySelector('.eu-scroll-viewport')
    window.nestedRailFrames = []
    let count = 0
    const record = () => {
      window.nestedRailFrames.push(h ? view.scrollLeft : view.scrollTop)
      if (++count < 55) requestAnimationFrame(record)
    }
    requestAnimationFrame(record)
  }, { once:true }), horizontal)
  await p.mouse.click(horizontal ? box.x+box.width-5 : box.x+box.width/2,
    horizontal ? box.y+box.height/2 : box.y+box.height-6)
  const finalRange = await view.evaluate((el,h) => h ? el.scrollWidth-el.clientWidth : el.scrollHeight-el.clientHeight, horizontal)
  await expect.poll(scroll).toBeGreaterThan(finalRange * .8)
  const end = await scroll()
  const frames = await p.evaluate(() => window.nestedRailFrames)
  if (reduced) assert(Math.abs((await scroll()) - finalRange) < 2)
  else assert(frames.some(y => y > 2 && y < finalRange - 2), JSON.stringify({ horizontal, frames, finalRange }))
  return { end, finalRange, frames }
}

// Let the arrival span the normal idle deadline. A late frame must not
// reverse the first scroll before the thumb and its gutter are fully visible.
async function checkDelayedReveal(frame, horizontal) {
  const result = await frame.evaluate(async (node, horizontal) => {
    const axis = horizontal ? 'horizontal' : 'vertical'
    const rail = node.querySelector('.eu-scrollbar[data-orientation="' + axis + '"]')
    const view = node.querySelector('.eu-scroll-viewport')
    const reveal = horizontal ? '--eu-scroll-reveal-x' : '--eu-scroll-reveal-y'
    const previous = node.style.getPropertyValue('--eu-enter')
    const read = () => horizontal ? Math.abs(view.scrollLeft) : view.scrollTop
    const start = performance.now()
    let shown = false, full = false, resumed = false
    try {
      node.style.setProperty('--eu-enter', '800ms')
      view.scrollTo({ top: horizontal ? 0 : 128, left: horizontal ? 128 : 0, behavior: 'instant' })
      while (performance.now() - start < 5000) {
        await new Promise(requestAnimationFrame)
        const active = rail.hasAttribute('data-scroll-travel')
        const opacity = getComputedStyle(rail).opacity
        if (active) shown = true
        if (active && opacity === '1' && getComputedStyle(node).getPropertyValue(reveal).trim() === '1') full = true
        if (shown && !active && opacity === '0') { resumed = true; break }
      }
      return { shown, full, resumed, moved: read() }
    } finally {
      node.style.setProperty('--eu-enter', previous)
    }
  }, horizontal)
  assert(result.moved >= 128 && result.shown && result.full && result.resumed, JSON.stringify(result))
}

export async function checkNestedRailMotion(browser, base) {
  const rows = []
  for (const horizontal of [false,true]) {
    const p = await browser.newPage({ viewport: { width: 1019, height: 745 } })
    try {
      const suffix = horizontal ? '?sample&mode=light#glass' : '?mode=light#default'
      await p.goto(base + suffix)
      await p.getByRole('button', { name: horizontal ? '查看实现' : '全局搜索', exact: true }).click()
      const frame = p.getByRole('dialog').locator(horizontal ? '.eu-scroll-code' : '.eu-spot-scroll')
      const rail = frame.locator('.eu-scrollbar[data-orientation="'+(horizontal?'horizontal':'vertical')+'"]')
      const view = frame.locator('.eu-scroll-viewport')
      await expect(rail).toHaveAttribute(horizontal ? 'data-has-overflow-x' : 'data-has-overflow-y', '')
      await checkDelayedReveal(frame, horizontal)
      const b = await rail.boundingBox()
      await p.mouse.move(b.x+b.width/2,b.y+b.height/2)
      // The dialog can still be translating into the viewport.
      await p.waitForTimeout(280)
      const seek = await trackClick(p,rail,view,horizontal,false)
      const consumer = view.locator('.eu-scroll-content')
      const content = await consumer.count() ? consumer : view
      const length = await lengthFrame(p,rail,content,horizontal)
      await p.emulateMedia({ reducedMotion:'reduce' })
      const reduced = await trackClick(p,rail,view,horizontal,true)
      rows.push({ horizontal, seek, length, reduced })
    } finally { await p.close() }
  }
  const p = await browser.newPage({ viewport:{width:1019,height:1200} })
  try {
    await p.goto(base + '?mode=dark#glass')
    await p.mouse.move(150, 145)
    const rail=p.getByRole('scrollbar',{name:'页面滚动'})
    await expect(rail).toHaveCSS('opacity','1')
    const length=await lengthFrame(p,rail,p.locator('.eu-suite-main'),false)
    rows.push({ document:true,length })
  } finally { await p.close() }
  return rows
}
