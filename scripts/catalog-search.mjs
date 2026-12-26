// Keep synonyms with the catalog. The gallery reuses them without shipping
// the entire catalog, examples and provenance in its initial bundle.
export const keywords = {
  TextArea: ['多行输入', '多行文本', '文本域', '剩余字数', '字数限制', 'textarea', 'multiline'],
  Checkbox: ['复选框', '勾选框', '半选', 'checkbox', 'indeterminate'],
  Tabs: ['标签页', '页签', '选项卡', '内容面板', 'tabs', 'tablist', 'tabpanel'],
  Popover: ['浮层', '交互浮层', '气泡面板', 'popover'],
  DialogPanel: ['重要确认', '确认框', 'alertdialog', 'alert dialog'],
  ScrollArea: ['滚动区', '滚动区域', '滚动条', 'scroll area', 'scrollbar'],
  ToastProvider: ['临时通知', '操作通知', '通知记录', '通知历史', '堆叠', '撤销', 'toast', 'sonner', 'undo'],
  DataTable: ['表格', '排序', '表格排序', '行选择', '表格多选', '多行选择', '批量选择', '批量勾选', '全选', '勾选', 'table', 'sort', 'row selection', 'bulk select', 'multi-select'],
  ActionMenu: ['下拉操作', '下拉菜单', 'dropdown menu'],
  ContextMenu: ['右键菜单', '上下文菜单', 'context menu'],
  Calendar: ['月历', '日历', '单日'],
  DatePicker: ['日期选择器', '日期筛选', '日期输入', 'date picker', 'date filter'],
}

export function matchesTerms(query, fields) {
  const text = fields.join(' ').normalize('NFKC').toLowerCase()
  const terms = query.normalize('NFKC').toLowerCase().trim().split(/\s+/u)
  return terms.every(term => text.includes(term))
}
