export const interfaceFontSizes = [12, 14, 17, 26]

// Browser-side measure. Exclude hidden accessibility-only nodes, SVG paths and
// the reader's adjustable document body. Controls and their text count once.
export function measureType() {
  const sizes = {}
  const specimens = { profileName: [], tearoffDay: [] }
  const clipped = []
  const tree = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const hits = []
  while (tree.nextNode()) if (tree.currentNode.textContent.trim()) hits.push(tree.currentNode)
  for (const input of document.querySelectorAll('input:not([type=hidden]),textarea')) {
    if (input.value || input.placeholder) hits.push(input)
  }
  for (const node of hits) {
    const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node
    if (el.closest('script,style,svg,option,[hidden],[inert],.eu-reading-text > div[style]')) continue
    if (el.matches('input') && /range|checkbox|radio|file/.test(el.type)) continue
    const css = getComputedStyle(el)
    if (css.visibility !== 'visible' || !el.checkVisibility({ checkOpacity: true })) continue
    const bounds = el.getBoundingClientRect()
    if (bounds.height < 4 || bounds.width < 3) continue
    const range = document.createRange()
    range.selectNodeContents(node)
    if (node.nodeType === Node.TEXT_NODE && range.getBoundingClientRect().width < 1) continue
    const label = el.tagName.toLowerCase() + (el.classList.length ? '.' + [...el.classList].join('.') : '')
    const px = Number.parseFloat(css.fontSize)
    // These two gallery specimens have independent type contracts. Their
    // sizes must never become valid options for other interface text.
    if (el.matches('.eu-show-profile-card .card__title')) specimens.profileName.push(px)
    else if (el.matches('.eu-example-tearoff[aria-hidden="true"] strong span')) specimens.tearoffDay.push(px)
    else {
      const items = sizes[px] ??= []
      if (!items.includes(label)) items.push(label)
    }
    if (el.matches('button,a,label,input,.eu-suite-card-foot code,.eu-suite-download,.eu-suite-footer,.eu-suite-inspector-note') &&
        el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2 && css.textOverflow !== 'ellipsis' &&
        !el.matches('input,textarea') && !clipped.includes(label)) clipped.push(label)
  }
  return { sizes, specimens, clipped, pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }
}
