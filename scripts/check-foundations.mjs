// Run after build, check:examples and review:build.
import { mkdirSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { chromium, expect } from '@playwright/test'
import { preview } from 'vite'

const site = await preview({ configFile:false, build:{outDir:'out'}, preview:{host:'127.0.0.1',port:0} })
const base = site.resolvedUrls.local[0]
const errors = []
mkdirSync('artifacts/foundations',{recursive:true})
let browser
try {
  browser = await chromium.launch()
  for (const glass of [false,true]) for (const mobile of [false,true]) {
    const skin = glass ? 'glass' : 'default'
    const width = mobile ? 375 : 1040
    const page = await browser.newPage({ viewport:{width,height:920}, reducedMotion:mobile ? 'reduce' : 'no-preference' })
    page.on('pageerror', error => errors.push(error.message))
    page.setDefaultTimeout(4500)
    const button = name => page.getByRole('button',{name,exact:true})
    const id = glass ? 'glass-foundations' : 'foundations'
    await page.goto(base + 'review/?case=' + id + '&mode=' + (mobile ? 'light&reduced&static' : 'dark'))
    const field = page.getByRole('combobox',{name:'影集命令'})
    await expect(field).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const frame = page.locator('.eu-review-workspace')
    const measure = () => frame.evaluate(node => {
      const material = getComputedStyle(node.querySelector('.eu-command-palette'))
      return {
        overflow:document.documentElement.scrollWidth - innerWidth,
        width:node.offsetWidth, direction:getComputedStyle(node).direction, optics:material.backdropFilter,
        panel:material.backgroundColor,
      }
    })
    const before = await measure()
    assert.ok(before.overflow <= 1 && before.width > 0, JSON.stringify(before))
    await page.screenshot({path:'artifacts/foundations/' + skin + '-' + width + '.png',fullPage:true})
    await button('折叠侧栏').click()
    await button('我的影集').click()
    await button('海岸').click()
    await expect(page.getByText('共 7 张')).toBeVisible()
    await field.fill('open')
    await field.press('Enter')
    const sub = page.getByRole('combobox',{name:'打开影集'})
    await sub.press('End')
    await sub.press('Enter')
    await expect(page.getByText('共 12 张')).toBeVisible()
    await sub.press('Escape')
    await expect(field).toHaveValue('open')
    await field.press('Escape')
    await field.press('Control+k')
    await expect(button('收藏')).toHaveAttribute('aria-pressed','true')
    await button('从右向左').click()
    assert.equal((await measure()).direction,'rtl')
    await page.getByRole('radio',{name:'原图'}).press('ArrowLeft')
    await expect(page.getByRole('cell',{name:'WEB'})).toBeVisible()
    await button('收起导出清单').click()
    await expect(page.getByRole('table')).toHaveCount(0)
    await button('查看导出清单').press('Enter')
    await expect(page.getByRole('table')).toBeVisible()
    assert.ok((await measure()).overflow <= 1)
    console.log(skin,width,before)
    await page.close()
  }
  const page = await browser.newPage({viewport:{width:1149,height:900}})
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(base + '#default')
  for (const [name,skin] of [['液态玻璃','glass'],['默认风格','default']]) {
    const choice = page.getByRole('radio',{name,exact:true})
    await choice.click()
    // The outgoing radio reflects the requested style before the lazy
    // gallery has mounted. Wait for the target grid before switching back.
    await expect(page.locator('.eu-suite-grid[data-library="' + skin + '"]')).toBeVisible()
    await expect(choice).toHaveAttribute('aria-checked','true')
    await page.evaluate(() => document.activeViewTransition?.finished)
  }
  const divider = page.getByRole('separator',{name:'调整演示分栏宽度'})
  await divider.scrollIntoViewIfNeeded()
  await divider.hover()
  const box = await divider.boundingBox()
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x+3,y)
  await page.mouse.down()
  await page.mouse.move(x+43,y,{steps:8})
  await page.mouse.up()
  assert.ok((await divider.boundingBox()).x >= box.x + 25)
  const moved = Number(await divider.getAttribute('aria-valuenow'))
  await divider.press('ArrowLeft')
  await expect(divider).toHaveAttribute('aria-valuenow',String(moved-5))
  await divider.press('Home')
  await expect(divider).toHaveAttribute('aria-valuenow','25')
  await divider.press('End')
  await expect(divider).toHaveAttribute('aria-valuenow','75')
  await divider.evaluate(el => Promise.allSettled(el.previousElementSibling.getAnimations().map(a=>a.finished)))
  const end = await divider.boundingBox()
  await page.mouse.move(end.x+.5,y)
  await page.mouse.down()
  await page.mouse.move(x,y,{steps:5})
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(divider).toHaveAttribute('aria-valuenow','75')
  for (const skin of ['default','glass']) {
    await page.goto(base+'review/?case=motion&draft='+skin)
    const editor = page.getByRole('textbox',{name:'版本备注'})
    await editor.fill('保留选区')
    await editor.evaluate(node => node.setSelectionRange(1,3,'backward'))
    for (const reducedMotion of ['reduce','no-preference']) {
      await page.emulateMedia({reducedMotion})
      await expect(editor).toBeFocused()
      assert.deepEqual(await editor.evaluate(node => [node.selectionStart,node.selectionEnd,node.selectionDirection]),[1,3,'backward'])
    }
    await page.getByRole('button',{name:'归档位置'}).press('Enter')
    for (const name of ['本地相册','云端相册','共享相册']) {
      await page.keyboard.press('Tab')
      const choice = page.getByRole('button',{name})
      await expect(choice).toBeFocused()
      assert.equal(await choice.evaluate(el => getComputedStyle(el.closest('.eu-reveal, li')).opacity),'1')
    }
    await page.getByRole('button',{name:'生成下一版'}).click()
    await expect(editor).toHaveValue('第 2 版')
    await expect(page.locator('.eu-content-transition input')).toHaveCount(1)
  }
  await page.goto(base+'review/?case=motion')
  for (let n=0;n<4;n++) await page.getByRole('button',{name:'生成下一版'}).click()
  await expect(page.locator('.eu-animated-number [aria-hidden]')).toHaveText('5')
  await expect(page.locator('.eu-content-transition > div')).toHaveCount(1)
  await page.getByRole('button',{name:'调换前两项'}).click()
  await expect(page.getByRole('listitem').first()).toContainText('排版')
  assert.deepEqual(errors,[])
  console.log('Both skins, narrow layouts, keyboard navigation and gallery switch OK')
} finally {
  await browser?.close()
  await site.close()
}
