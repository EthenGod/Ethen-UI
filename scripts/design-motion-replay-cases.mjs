import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'

const wide = { width: 1120, height: 760 }
const narrow = { width: 320, height: 700 }
const button = (root, name) => root.getByRole('button', { name, exact: true })
const choice = (root, name) => button(root, name).or(root.getByRole('radio', { name, exact: true }))
const card = (page, id) => page.locator('[data-component="' + id + '"]')
const open = '/?mode=light#default'
const glass = '/?mode=dark#glass'

async function center(locator) {
  await locator.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
}

async function accordion(page) {
  const item = card(page, 'accordion')
  await center(item)
  const trigger = button(item, '交互与动效')
  await trigger.focus()
  const activate = () => page.keyboard.press('Enter')
  return {
    crop: { target: item.locator('.eu-suite-stage'), width: 474, height: 374 },
    steps: [[180, '展开', activate], [290, '反向收起', activate], [590, '再次展开', activate]],
    verify: async () => assert.equal(await trigger.getAttribute('aria-expanded'), 'true'),
  }
}

async function sheet(page) {
  const trigger = button(card(page, 'glass-sheet'), '打开侧边面板')
  await center(trigger)
  await trigger.focus()
  const enter = () => page.keyboard.press('Enter')
  const escape = () => page.keyboard.press('Escape')
  return {
    steps: [[160, '打开抽屉', enter], [290, '进入中按 Escape', escape], [690, '重开', enter], [1100, '关闭', escape]],
    verify: async () => {
      assert.equal(await page.getByRole('dialog').count(), 0)
      assert(await trigger.evaluate(el => el === document.activeElement))
    },
  }
}

async function search(page) {
  const toolbar = page.locator('.eu-suite-toolbar')
  const input = toolbar.locator('input')
  const cards = page.locator('.eu-suite-grid > [data-component]')
  const ids = () => cards.evaluateAll(nodes => nodes.map(node => node.dataset.component))
  // Search must restore the original cards, including their order. The
  // gallery coverage check separately verifies the complete inventory.
  await card(page, 'select').waitFor({ state: 'attached' })
  const original = await ids()
  assert.equal(new Set(original).size, original.length)
  await input.focus()
  await toolbar.evaluate(el => {
    const header = document.querySelector('.eu-suite-header').getBoundingClientRect()
    window.scrollBy({ top: el.getBoundingClientRect().top - header.height - 12, behavior: 'instant' })
  })
  return {
    steps: [
      [180, '搜索 select', async () => {
        await input.fill('select')
        const filtered = await ids()
        assert(filtered.includes('select') && filtered.length < original.length)
        assert(filtered.every(id => original.includes(id)))
      }],
      [700, '清空搜索', () => input.fill('')],
    ],
    verify: async () => {
      assert.equal(await input.inputValue(), '')
      assert.deepEqual(await ids(), original)
    },
  }
}

async function inspector(page) {
  const launch = card(page, 'buttons').getByRole('button', { name: /放大/ })
  await launch.click()
  const tabs = page.getByRole('dialog').locator('.eu-suite-inspector-toolbar')
  await choice(tabs, '效果预览').waitFor()
  return {
    steps: [[170, '切到最小用法', () => choice(tabs, '最小用法').click()],
      [690, '返回效果预览', () => choice(tabs, '效果预览').click()]],
    verify: async () => assert.equal(await page.getByRole('dialog').locator('pre').count(), 0),
  }
}

async function cover(page) {
  const picture = page.locator('.eu-proof-mat img')
  await picture.evaluate(img => img.decode())
  const format = page.getByRole('combobox', { name: '封面画幅' })
  return {
    steps: [[170, '画幅改为 1∶1', () => format.selectOption('1:1')], [290, '切到 4∶3', () => format.selectOption('4:3')],
      [700, '回到 3∶2', () => format.selectOption('3:2')]],
    verify: async () => {
      assert.equal(await format.inputValue(), '3:2')
      const box = await picture.boundingBox()
      assert(box && box.height > 0 && Math.abs(box.width - box.height * 1.5) < 1, 'The cover must visibly return to 3:2')
    },
  }
}

async function preview(page) {
  const group = page.locator('.eu-proof-states')
  const form = page.locator('.eu-proof-fields')
  await page.locator('.eu-proof-mat img').evaluate(img => img.decode())
  return {
    steps: [[150, '按钮设为等待', () => choice(group, '等待').click()],
      [600, '恢复正常', () => choice(group, '正常').click()],
      [820, '预览封面', () => button(form, '预览封面').click()]],
    verify: async () => assert(await page.getByRole('dialog', { name: '封面预览' }).isVisible()),
  }
}

async function loadList(page) {
  const state = page.getByRole('combobox', { name: '测试列表状态' })
  await state.selectOption('loading')
  const results = page.locator('.eu-data-results')
  return {
    steps: [[280, '加载完成', () => state.selectOption('ready')],
      [790, '重新加载', () => state.selectOption('loading')],
      [910, '再次显示内容', () => state.selectOption('ready')]],
    verify: async () => assert.equal(await results.locator('li').count(), 2),
  }
}

async function revisions(page) {
  const next = button(page, '生成下一版')
  await center(next)
  await next.focus()
  const generate = () => page.keyboard.press('Enter')
  return {
    steps: [[180, '生成第 2 版', generate], [290, '立即生成第 3 版', generate]],
    verify: async () => assert(await page.getByText('当前版本 3', { exact: true }).isVisible()),
  }
}

async function changeStyle(page) {
  const nav = page.getByRole('navigation', { name: '组件库风格' })
  let loading = false, released = false
  await page.route('**/assets/glass-skin-*.js', async route => {
    loading = true
    await wait(450)
    released = true
    await route.continue()
  })
  return {
    steps: [[180, '首次选择液态玻璃', () => nav.getByText('液态玻璃', { exact: true }).click()],
      [345, '模块返回前选回默认', async () => {
        assert(loading && !released, 'The second action must precede the real module response')
        await nav.getByText('默认风格', { exact: true }).click()
      }]],
    tail: 860,
    verify: async () => {
      assert(released)
      const style = await page.locator('.eu-suite-grid').getAttribute('data-library')
      assert(['default', 'glass'].includes(style))
      return style === 'glass' ? '最终显示液态玻璃' : '最终显示默认风格'
    },
  }
}

export const scenes = [
  { id: 'accordion', name: '默认折叠面板折返', route: open, viewport: wide, theme: 'light', prepare: accordion },
  { id: 'glass-sheet', name: '玻璃抽屉打断与重开', route: glass, viewport: narrow, theme: 'dark', prepare: sheet },
  { id: 'glass-sheet-reduced', name: '系统减少动态下的玻璃抽屉', route: glass, viewport: narrow, theme: 'dark', reduced: true, prepare: sheet },
  { id: 'filter', name: '展厅搜索与卡片重排', route: open, viewport: wide, theme: 'light', prepare: search },
  { id: 'inspector', name: '窄窗详情视图切换', route: open, viewport: narrow, theme: 'light', prepare: inspector },
  { id: 'cover-format', name: '玻璃影集画幅连续切换', route: '/?sample&mode=light#glass', viewport: wide, theme: 'light', prepare: cover },
  { id: 'cover-preview', name: '影集等待、恢复与预览', route: '/?sample&mode=light#default', viewport: wide, theme: 'light', prepare: preview },
  { id: 'load-list', name: '列表加载与内容接替', route: '/review/?case=list&mode=dark', viewport: { width: 800, height: 520 }, theme: 'dark', prepare: loadList },
  { id: 'revision', name: '内容连续换版', route: '/review/?case=motion&mode=light', viewport: { width: 600, height: 580 }, theme: 'light', prepare: revisions },
  { id: 'style-cancel', name: '首次切换风格时折返（模块延迟 450ms）', route: open, viewport: wide, theme: 'light', prepare: changeStyle },
]
