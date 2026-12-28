import { gallerySize } from './gallery-inventory.mjs'
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { checkLoadingVisibility } from './check-loading-visibility.mjs'

function parts(icon) {
  return icon.evaluate(el => Array.from(el.children, p => {
    const css = getComputedStyle(p)
    return [css.translate, css.scale, css.rotate]
  }))
}
function opacity(part) { return part.evaluate(el => Number(getComputedStyle(el).opacity)) }
async function finish(icon) {
  await icon.evaluate(el => {
    for (const p of el.children) getComputedStyle(p).getPropertyValue('translate')
    for (const a of el.getAnimations({subtree:true})) a.finish()
  })
}
async function stateLevels(page, reduced) {
  const signal = page.locator('svg[data-eu-icon-state="signal"]')
  const wifi = page.getByRole('switch', {name:'无线连接',exact:true})
  await wifi.press('Space')
  await expect(signal).toHaveAttribute('data-on','false')
  await expect.poll(() => opacity(signal.locator(':scope > :nth-child(2)'))).toBeLessThan(.55)
  await expect(signal.locator('.eu-signal-off')).toHaveCSS('opacity','1')
  await wifi.press('Space')
  await expect.poll(() => opacity(signal.locator(':scope > :nth-child(2)'))).toBe(1)
  await expect(signal.locator('.eu-signal-off')).toHaveCSS('opacity','0')
  const cloud = page.locator('svg[data-eu-icon-state="sync"]')
  await page.getByRole('switch',{name:'自动同步',exact:true}).press('Space')
  await expect(cloud).toHaveAttribute('data-on','true')
  await expect(cloud).toHaveClass(/eu-icon-cloud-sync/)
  const volume = page.locator('svg[data-eu-icon-level="volume"]')
  const wave = volume.locator(':scope > :last-child')
  await page.getByRole('button',{name:'轻声',exact:true}).click()
  await expect.poll(() => opacity(wave)).toBeLessThan(.3)
  await page.getByRole('button',{name:'沉浸',exact:true}).click()
  await expect.poll(() => opacity(wave)).toBeGreaterThan(.85)
  if (reduced) {
    const duration = await wave.evaluate(el => Math.max(...getComputedStyle(el).transitionDuration.split(',').map(parseFloat)))
    assert(duration <= .000001, 'Reduced motion should not animate volume waves')
  }
  const lock = page.locator('label [data-eu-icon-passive="locked"]')
  assert.equal(await lock.evaluate(el=>el.getAnimations({subtree:true}).length),0)
}

// Exercise validation and pending controls in both album routes.
async function coverFeedback(page, base, skin, reduced) {
  await page.goto(base + '?sample' + (reduced === 'app' ? '&motion=reduced' : '') + '#' + skin)
  const title = page.getByRole('textbox', {name:'封面标题'})
  const original = await title.inputValue()
  const alert = page.locator('.eu-proof-fields .eu-field-message')
  const button = page.locator('.eu-proof-fields > button')
  await title.fill('')
  await expect(button).toBeDisabled()
  if (skin === 'default') assert(await opacity(button) < 1)
  await expect(title).toHaveAccessibleDescription('请输入封面标题')
  await expect(title).toBeFocused()
  await expect(alert).toHaveCSS('opacity','1')
  await expect(alert.locator('svg')).toHaveAttribute('aria-hidden','true')
  assert.deepEqual(await alert.locator('svg > *').evaluateAll(parts =>
    parts.map(p=>getComputedStyle(p).animationName)
  ), reduced ? ['none','none','none'] : ['none','eu-icon-ink-in','eu-icon-ink-in'])
  await title.fill(original)
  await expect(alert).toHaveCount(0)
  await expect(title).not.toHaveAttribute('aria-invalid','true')
  await expect(button).toBeEnabled()
  await page.locator('.eu-proof-states').getByText('等待', {exact:true}).click()
  await expect(button).toHaveAttribute('data-pending', 'true')
  await expect(button).toHaveAttribute('aria-disabled', 'true')
  await expect(button).toHaveCSS('opacity', '1')
  const glyph = button.locator(skin === 'default' ? '[data-slot="spinner"]' : '.eu-icon-loader-circle')
  if (!reduced) await checkLoadingVisibility(page, glyph)
  // A symmetric easing can be nonlinear even if the halfway angle is 180°.
  const result = await glyph.evaluate(el => {
    const css = getComputedStyle(el)
    const spin = el.getAnimations().find(a => a.effect.getTiming().iterations === Infinity)
    if (!spin) return { angles:null }
    const duration = spin.effect.getTiming().duration
    spin.pause()
    const angle = () => {
      if (css.rotate !== 'none') return parseFloat(css.rotate)
      const m = new DOMMatrix(css.transform)
      return (Math.atan2(m.b, m.a) * 180 / Math.PI + 360) % 360
    }
    return { angles:[.25,.5,.75].map(f => { spin.currentTime = duration * f; return angle() }) }
  })
  if (reduced) assert.equal(result.angles, null, 'Reduced motion must not keep a spinner running')
  else {
    const [a,b,c] = result.angles
    assert(a > 0 && 90 - a > 5 && Math.abs(b - 180) < 1 && c - 270 > 5 && c < 360,
      'Waiting should rotate continuously, but not at constant speed: '+result.angles)
  }
  await page.locator('.eu-proof-states').getByText('正常', {exact:true}).click()
  await expect(glyph).toHaveCount(0)
  await expect(button).toBeEnabled()
}

async function checkNoticeAndEmpty(page, skin) {
  if (skin === 'default') {
    const group = page.getByRole('group', {name:'提示状态'})
    await group.getByRole('button', {name:'提醒'}).click()
    await group.getByRole('button', {name:'成功'}).click()
    const tick = page.locator('.eu-notice [data-eu-icon-entry="success"] path')
    const proof = await tick.evaluate(path => {
      const css = getComputedStyle(path), length = path.getTotalLength()
      const start = path.getPointAtLength(0), end = path.getPointAtLength(length)
      const ring = path.previousElementSibling
      const anim = path.getAnimations().find(a => a.animationName === 'eu-icon-notice-confirm')
      if (!anim) return null
      anim.pause()
      const at = t => { anim.currentTime = t * anim.effect.getTiming().duration; return parseFloat(css.strokeDashoffset) }
      return { leftIsPathEnd:end.x < start.x, values:[at(0),at(.5),at(1)], length,
        ringAnimations:ring.getAnimations().length }
    })
    assert(proof?.leftIsPathEnd && proof.values[0] <= -proof.length)
    assert(proof.values[1] > proof.values[0] / 2 && proof.values[1] < 0)
    assert.equal(proof.values[2], 0)
    assert.equal(proof.ringAnimations, 0)
    // The lightweight button performs the action in place; it is not navigation.
    await expect(page.getByRole('button',{name:'轻量',exact:true}).locator('[data-eu-icon-direction]')).toHaveCount(0)
  }
  await page.getByPlaceholder('搜索组件…',{exact:true}).fill('__no_component_matches__')
  const empty = page.locator('.eu-suite-empty')
  await expect(empty.getByText('没有找到组件')).toBeVisible()
  const icon = empty.locator('svg[data-eu-icon-entry="empty-search"]')
  assert.deepEqual(await icon.evaluate(el => Array.from(el.children, p =>
    [p.localName,getComputedStyle(p).animationName])), [
    ['path','eu-icon-ink-in'], ['path','eu-icon-ink-in'], ['circle','none'], ['path','none'],
  ], 'Only the crossed strokes of an unsuccessful search should appear; the lens stays fixed')
}

export async function checkIconVocabulary(browser, base) {
  const result = {}
  for (const skin of ['default','glass']) {
    const p = await browser.newPage({viewport:{width:1221,height:1200}})
    try {
      await p.goto(base+'?mode=dark#'+skin)
      if (skin==='glass') {
        await stateLevels(p,false)
        const save = p.getByRole('button',{name:'保存更改',exact:true})
        const glyph = save.locator('svg')
        const before = await parts(glyph)
        await save.hover()
        await expect.poll(() => parts(glyph)).not.toEqual(before)
        await finish(glyph)
        const after = await parts(glyph)
        assert.deepEqual(before.slice(0,-1),after.slice(0,-1),'Save case remains stationary')
        await save.click()
        await expect(p.getByRole('button',{name:'已保存',exact:true}).locator('svg')).toHaveAttribute('data-eu-icon-feedback','confirm')
      } else {
        const accordion = p.getByRole('button',{name:'交互与动效',exact:true})
        const arrow = accordion.locator('[data-slot="accordion-indicator"]')
        await accordion.click()
        await expect(arrow).toHaveCSS('rotate','-180deg')
        const rect = p.locator('svg[data-eu-icon-level="brightness"] path').first()
        await p.getByRole('slider',{name:'亮度',exact:true}).press('Home')
        await expect.poll(() => opacity(rect)).toBeLessThan(.5)
        await p.getByRole('slider',{name:'亮度',exact:true}).press('End')
        await expect.poll(() => opacity(rect)).toBe(1)
        await p.getByRole('button',{name:'阅读预览',exact:true}).click()
        const close=p.getByRole('button',{name:'关闭阅读预览',exact:true})
        await close.hover()
        await expect(close.locator('path')).toHaveCSS('scale','0.86')
        await close.click()
      }
      await p.getByRole('button',{name:'全局搜索',exact:true}).click()
      const options = p.getByRole('listbox').getByRole('option')
      await expect(options.first()).toBeVisible()
      const count = await options.count()
      assert.equal(count,gallerySize(skin))
      const checked = new Set()
      for (let i=0;i<count;i++) {
        const active=await options.evaluateAll(nodes=>nodes.findIndex(node=>node.getAttribute('aria-selected')==='true'))
        const next=options.nth((active+1)%count)
        const glyph=next.locator('.eu-spot-item-icon svg')
        await finish(glyph)
        const before=await parts(glyph)
        await p.keyboard.press('ArrowDown')
        await expect(next).toHaveAttribute('aria-selected','true')
        await finish(glyph)
        const name=await glyph.getAttribute('data-eu-icon-action')
        assert.notDeepEqual(await parts(glyph),before,'No part changed for '+skin+':'+name)
        const curves = await glyph.evaluate(el => Array.from(el.children, p => getComputedStyle(p).transitionTimingFunction))
        assert(curves.every(c => c.includes('cubic-bezier') && !/\blinear\b/.test(c)), 'Search option must ease: '+name)
        checked.add(name)
      }
      result[skin]=Array.from(checked)
      assert.equal(checked.size,count)
      await p.keyboard.press('Escape')
      await expect(p.getByRole('dialog',{name:'全局搜索'})).not.toBeVisible()
      await checkNoticeAndEmpty(p,skin)
      await coverFeedback(p,base,skin,false)
    } finally { await p.close() }
  }
  for (const source of ['system','app']) {
    const p=await browser.newPage({reducedMotion:source==='system'?'reduce':'no-preference'})
    try {
      await p.goto(base+'?mode=dark'+(source==='app'?'&motion=reduced':'')+'#glass')
      await stateLevels(p,true)
      for (const skin of ['default','glass']) await coverFeedback(p,base,skin,source)
    } finally { await p.close() }
  }
  return result
}
