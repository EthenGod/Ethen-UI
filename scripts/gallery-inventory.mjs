// Expected gallery membership is independent of the rendered DOM.
export const collections = {
  default: { label: '默认风格', title: '默认风格组件库', ids: ['buttons', 'fields', 'selection', 'select', 'tabs', 'slider', 'card', 'popover', 'modal', 'feedback', 'accordion', 'resizable', 'skeleton', 'navigation'] },
  glass: { label: '液态玻璃', title: '液态玻璃组件库', ids: ['glass-buttons', 'glass-fields', 'glass-select', 'glass-switch', 'glass-slider', 'glass-segmented', 'glass-surface', 'glass-dialog', 'glass-sheet', 'glass-tooltip', 'glass-skeleton', 'glass-navigation'] },
}
export const gallerySize = skin => collections[skin].ids.length
