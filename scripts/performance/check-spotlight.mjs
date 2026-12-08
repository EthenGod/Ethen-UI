import assert from 'node:assert/strict'
import {chromium,expect} from '@playwright/test'
// Pass the full production fixture URLs built by both revisions.
const [baseline, candidate, pairsArg = '3'] = process.argv.slice(2)
const pairs = Number(pairsArg)
assert(baseline && candidate && Number.isInteger(pairs) && pairs > 0)
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
const browser = await chromium.launch(executablePath ? { executablePath } : {})
async function sample(side, style, n) {
  const context=await browser.newContext({viewport:{width:1221,height:1000}, reducedMotion:'reduce',colorScheme:'dark'})
  try {
    const page=await context.newPage()
    const cdp = await context.newCDPSession(page)
    await cdp.send('Performance.enable')
    const url = new URL(side === 'base' ? baseline : candidate)
    url.searchParams.set('style', style)
    url.searchParams.set('n', String(n))
    await page.goto(url.href)
    const trigger=page.getByRole('button',{name:'全局搜索'})
    await trigger.press('Enter')
    const dialog=page.getByRole('dialog',{name:'全局搜索'})
    const input=dialog.getByRole('textbox')
    await expect(input).toBeFocused()
    await expect(dialog.getByRole('option')).toHaveCount(n)
    await input.fill('Component')
    await expect(dialog.getByRole('option')).toHaveCount(n)
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    const values = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]))
    const before=await values()
    const events=40
    for(let i=0;i<events;i++) await page.keyboard.press(i%2?'ArrowUp':'ArrowDown')
    await expect(input).toHaveAttribute('aria-activedescendant', /option-0$/)
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    const after=await values()
    await input.press('Enter')
    await expect(page.locator('body')).toHaveAttribute('data-picked','0')
    await expect(trigger).toBeFocused()
    return Object.fromEntries(['ScriptDuration','TaskDuration','LayoutDuration'].map(k=>[k,(after[k]-before[k])*1000]))
  } finally { await context.close() }
}
try {
  const results=[]
  for(let i=0;i<pairs;i++) for(const style of ['default','glass']) for(const n of [25,1500]) {
    const row={style,n,i}
    for(const side of i%2?['candidate','base']:['base','candidate']) row[side]=await sample(side,style,n)
    results.push(row)
  }
  console.log(JSON.stringify({browser:browser.version(),eventCount:40,results},null,2))
}finally{await browser.close()}
