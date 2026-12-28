import { spawnSync } from 'node:child_process'
import { expect, it } from 'vitest'
import { entries } from '../catalog.json'

function find(...terms: string[]) {
  const run = spawnSync(process.execPath, ['scripts/catalog.mjs', 'find', ...terms, '--json'], { encoding: 'utf8' })
  expect(run.stderr).toBe('')
  const result: { entries: { name: string }[] } = JSON.parse(run.stdout)
  expect(run.status).toBe(result.entries.length ? 0 : 1)
  return result.entries.map(item => item.name)
}

const tables = ['DataTable', 'GlassDataTable']
it.each([
  [['排序'], tables],
  [['表格 排序'], tables],
  [['排序', '表格'], tables],
  [['批量选择'], tables],
  [['表格多选'], tables],
  [['ＧＬＡＳＳ　Table   SORT'], ['GlassDataTable']],
  [['玻璃 排序'], ['GlassDataTable']],
  [['getRowLabel'], tables],
  [['日期筛选'], ['DatePicker', 'GlassDatePicker']],
  [['右键菜单'], ['ContextMenu', 'GlassContextMenu']],
  [['重要确认'], ['DialogPanel', 'GlassDialog']],
  [['撤销'], ['ToastProvider', 'GlassToastProvider']],
  [['多行输入'], ['TextArea', 'GlassTextArea']],
  [['复选框'], ['Checkbox', 'GlassCheckbox']],
  [['页签'], ['Tabs', 'GlassTabs']],
  [['交互浮层'], ['Popover', 'GlassPopover']],
  [['滚动区域'], ['ScrollArea', 'GlassScrollArea']],
  [['表格 日期'], []],
  [['批量删除'], []],
  [[], entries.map(item => item.name)],
])('find %j matches all terms in one entry', (terms, expected) => {
  expect(find(...terms)).toEqual(expected)
})

it('keeps entries discoverable by their pinned source revision', () => {
  const pinned = entries.find(item => item.source.revision)
  expect(pinned).toBeDefined()
  expect(find(pinned!.source.revision!)).toContain(pinned!.name)
})
