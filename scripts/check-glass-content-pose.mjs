import { gallerySize } from './gallery-inventory.mjs'
import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

const motion = 'data-dk-glass-motion'
const contact = 'data-dk-glass-contact'
const card = id => '[data-component="' + id + '"]'

export async function checkGlassContentPose(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1226, height: 1200 }, deviceScaleFactor: 1.25 })
  const cases = []
  async function checkPose(name, host, grip, contents, position) {
    await grip.hover(position ? { position } : {})
    await expect(host).not.toHaveAttribute(motion, '')
    const sample = () => host.evaluate((el, selectors) => {
      const nodes = selectors.flatMap(s => [...el.querySelectorAll(s)]).filter(node => {
        const { width, height } = node.getBoundingClientRect()
        return width > 0 && height > 0
      })
      const text = nodes.find(node => node.firstChild?.nodeType === Node.TEXT_NODE && node.firstChild.textContent.trim())
      const range = text && document.createRange()
      if (range) range.selectNode(text.firstChild)
      return [el, ...nodes, ...(range ? [range] : [])].map(node => {
        const { x, y, width, height } = node.getBoundingClientRect()
        return { x, y, width, height }
      })
    }, contents)
    const idle = await sample()
    assert(idle.length > 1, name + ': missing content')
    const assertPose = async (phase) => {
      const [frame, ...children] = await sample()
      assert.equal(children.length, idle.length - 1, name + ': ' + phase)
      const sx = frame.width / idle[0].width
      const sy = frame.height / idle[0].height
      let max = 0
      for (const [i, observed] of children.entries()) {
        const from = idle[i + 1]
        const expected = { x: frame.x + (from.x - idle[0].x) * sx,
          y: frame.y + (from.y - idle[0].y) * sy, width: from.width * sx, height: from.height * sy }
        for (const key of Object.keys(expected)) max = Math.max(max, Math.abs(expected[key] - observed[key]))
      }
      assert(max < .12, name + ': ' + phase + ' content drift: ' + max + ' CSS px')
      await expect(host.locator('[' + motion + ']')).toHaveCount(0)
      return max
    }
    const box = await grip.boundingBox()
    assert(box)
    const x = box.x + (position?.x ?? box.width / 2)
    const y = box.y + (position?.y ?? box.height / 2)
    await page.mouse.move(x, y)
    await page.mouse.down()
    const errors = []
    try {
      await expect(host).toHaveAttribute(contact, '')
      await expect.poll(async () => (await sample())[0].height - idle[0].height).toBeGreaterThan(.05)
      errors.push(await assertPose('held'))
      for (const [dx, dy] of [[47, 0], [-39, 0], [0, 35]]) {
        await page.mouse.move(x + dx, y + dy, { steps: 4 })
        await expect(host).toHaveAttribute('data-dk-glass-dragging', '')
        errors.push(await assertPose('drag ' + dx + ',' + dy))
      }
    } finally { await page.mouse.up() }
    errors.push(await assertPose('release'))
    await expect(host).not.toHaveAttribute(motion, '')
    errors.push(await assertPose('settled'))
    cases.push({ name, maxDrift: Math.max(...errors) })
  }
  try {
    await page.goto(base + '?mode=dark#glass')
    const cards = page.locator('#components [data-component]')
    await expect(cards).toHaveCount(gallerySize('glass'))
    for (const id of await cards.evaluateAll(nodes => nodes.map(node => node.dataset.component))) {
      const host = page.locator(card(id))
      await host.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await checkPose(id, host, host.locator('h2'), [
        ':scope > .eu-suite-material-layer', 'h2', '.eu-suite-card-foot code',
        // The clipped native autofill input is fixed to the viewport until its
        // ancestor transforms. Measure the actual editable date segments instead.
        '.eu-suite-stage :is(button,input,select,svg):not([hidden],[aria-hidden=true] > input[type=date])',
        '.eu-date-part', '.eu-example-tearoff', '.eu-data-table td', '.eu-context-area img',
      ])
    }

    const save = page.getByRole('button', { name: '保存更改', exact: true })
    await checkPose('button icon and label', save, save, ['svg', '.eu-lg-save-label'])
    const reading = page.locator('.eu-reading-spread')
    await checkPose('reading surface', reading, reading, [
      ':scope > .eu-suite-material-layer', 'input', 'select', '.eu-reading-text h3', '.eu-reading-text p',
    ], { x: 8, y: 8 })

    for (const [id, opener] of [['glass-dialog', '新建项目'], ['glass-sheet', '打开侧边面板']]) {
      await page.locator(card(id)).getByRole('button', { name: opener, exact: true }).click()
      const host = page.locator('.dk-dialog')
      await expect(host).toBeVisible()
      await expect(host).not.toHaveAttribute('data-entering', '')
      await checkPose(id + ' open', host, host.locator('.dk-dialog-header h2'), [
        '.dk-dialog-header h2', '.dk-dialog-header p', '.dk-dialog-header button', '.dk-dialog-body select',
        '.dk-dialog-body input', '.dk-dialog-actions button',
      ])
      await page.keyboard.press('Escape')
      await expect(host).toHaveCount(0)
    }

    await page.getByRole('button', { name: '全局搜索', exact: true }).click()
    const results = page.locator('.eu-spot-panel')
    await expect(results.getByRole('option').first()).toBeVisible()
    await expect(page.locator('.eu-spot-dialog')).toHaveAttribute('data-presence', 'open')
    await checkPose('spotlight results', results, results, [
      ':scope > .eu-suite-material-layer', '[role=option] svg', '[role=option] span',
    ], await results.evaluate(el => ({ x: el.clientWidth / 2, y: el.clientHeight * .009 })))
    return cases
  } finally { await page.close() }
}
