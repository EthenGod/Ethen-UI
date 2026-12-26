// Expected gallery membership is independent of the rendered DOM.
export const collections = {
  default: { label: '默认风格', title: '默认风格组件库', ids: ['buttons', 'fields', 'selection', 'select', 'notes', 'tabs', 'slider', 'card', 'popover', 'modal', 'feedback', 'toast', 'accordion', 'resizable', 'skeleton', 'menu', 'table', 'dates', 'scroll', 'navigation'] },
  glass: { label: '液态玻璃', title: '液态玻璃组件库', ids: ['glass-buttons', 'glass-fields', 'glass-select', 'glass-switch', 'glass-notes', 'glass-slider', 'glass-segmented', 'glass-tabs', 'glass-surface', 'glass-dialog', 'glass-sheet', 'glass-popover', 'glass-tooltip', 'glass-toast', 'glass-skeleton', 'glass-menu', 'glass-table', 'glass-dates', 'glass-scroll', 'glass-navigation'] },
}
export const gallerySize = skin => collections[skin].ids.length
