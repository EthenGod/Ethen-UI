import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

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
  await expect.poll(() => opacity(signal.locator(':scope > :last-child'))).toBeLessThan(.55)
  await wifi.press('Space')
  await expect.poll(() => opacity(signal.locator(':scope > :last-child'))).toBe(1)
  const cloud = page.locator('svg[data-eu-icon-state="sync"]')
  await page.getByRole('switch',{name:'自动同步',exact:true}).press('Space')
  await expect(cloud).toHaveAttribute('data-on','true')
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
      assert.equal(count,skin==='default'?13:11)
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
        checked.add(name)
      }
      result[skin]=Array.from(checked)
      assert.equal(checked.size,count)
    } finally { await p.close() }
  }
  for (const source of ['system','app']) {
    const p=await browser.newPage({reducedMotion:source==='system'?'reduce':'no-preference'})
    try {
      await p.goto(base+'?mode=dark'+(source==='app'?'&motion=reduced':'')+'#glass')
      await stateLevels(p,true)
    } finally { await p.close() }
  }
  return result
}
