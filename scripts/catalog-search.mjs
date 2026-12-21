// Keep synonyms with the catalog. The gallery reuses them without shipping
// the entire catalog, examples and provenance in its initial bundle.
export const keywords = {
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
