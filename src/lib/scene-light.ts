/** One incident light per document. Receivers shade their own materials. */
export interface SceneLightPoint {
  x: number
  y: number
  target: Element
  contact: Element | null
  held: boolean
  power: number
  geometryChanged: boolean
}

interface Receiver {
  paint?: (point: SceneLightPoint) => void
  clear?: () => void
  canHold?: (target: Element) => boolean
}

const roots = '[data-eu-light-root]'
const hubs = new WeakMap<Document, ReturnType<typeof createHub>>()

function createHub(doc: Document) {
  const win = doc.defaultView!
  const controller = new win.AbortController()
  const passive = { capture: true, passive: true, signal: controller.signal }
  const scenes = new Map<HTMLElement, Receiver>()
  const limits = ['prefers-reduced-motion:reduce', 'prefers-reduced-transparency:reduce', 'prefers-contrast:more', 'forced-colors:active']
    .map(query => win.matchMedia('(' + query + ')'))
  const field = doc.createElement('div')
  field.className = 'eu-scene-light'
  field.setAttribute('aria-hidden', 'true')
  const source = doc.createElement('span')
  field.append(source)
  let receiver: Receiver | undefined, outer: HTMLElement | null = null
  let backdrop: HTMLElement | null = null
  let target: Element | null = null, contact: Element | null = null
  let x = 0, y = 0, frame = 0, timer = 0, id = -1, touch = false
  let startX = 0, startY = 0, held = false, power = 0, last = 0, geometryChanged = true

  function endContact() {
    win.clearTimeout(timer)
    id = -1
    held = false
    if (!power) contact = null
  }
  function clear() {
    endContact()
    receiver?.clear?.()
    win.cancelAnimationFrame(frame)
    frame = last = power = 0
    target = contact = null
    geometryChanged = true
    field.removeAttribute('data-on')
    if (field.hidePopover && field.hasAttribute('popover') && field.matches(':popover-open')) field.hidePopover()
  }
  function scope(el: Element) {
    const nearest = el.closest<HTMLElement>(roots + ',[data-dk-theme]')
    return nearest ? scenes.get(nearest) : undefined
  }
  function queue() {
    if (!frame && target) frame = win.requestAnimationFrame(draw)
  }
  function draw(now: number) {
    frame = 0
    if (doc.hidden || limits.some(pref => pref.matches)) { clear(); return }
    if (geometryChanged && target && id === -1 && !power) target = doc.elementFromPoint(x, y)
    if (!target?.isConnected) { clear(); return }
    let scene = target.closest<HTMLElement>(roots)
    if (!scene) { clear(); return }
    for (let parent = scene.parentElement?.closest<HTMLElement>(roots); parent; parent = parent.parentElement?.closest<HTMLElement>(roots)) scene = parent
    const next = scope(contact || target)
    if (receiver !== next) { receiver?.clear?.(); receiver = next }
    if (scene !== outer || !field.isConnected) {
      outer = scene
      backdrop = scene.querySelector<HTMLElement>(':scope > [data-eu-light-backdrop]')
      if (backdrop) {
        field.removeAttribute('popover')
        backdrop.append(field)
      }
      field.toggleAttribute('data-backdrop', !!backdrop)
      geometryChanged = true
    }
    if (!backdrop) {
      // Opaque toolbar and native modal surfaces occlude a backdrop light.
      // Keep the one low-intensity wash in the currently hit painting plane.
      const modal = target.closest<HTMLElement>('dialog[open],[role=dialog],[popover]')
      const plane = modal || scene
      if (field.parentElement !== plane) plane.append(field)
      if (typeof field.showPopover === 'function' && !touch) {
        if (!field.hasAttribute('popover')) field.setAttribute('popover', 'manual')
        if (!field.matches(':popover-open')) field.showPopover()
      }
    }
    if (geometryChanged && !field.hasAttribute('data-backdrop')) {
      const b = scene.getBoundingClientRect()
      field.style.clipPath = 'inset(' + [Math.max(0, b.top), Math.max(0, win.innerWidth - b.right), Math.max(0, win.innerHeight - b.bottom), Math.max(0, b.left)].map(n => n + 'px').join(' ') + ')'
    } else if (field.hasAttribute('data-backdrop')) field.style.removeProperty('clip-path')
    const elapsed = Math.min(50, now - (last || now - 16))
    last = now
    power = held ? Math.min(1, power + elapsed / 220) : Math.max(0, power - elapsed / 190)
    if (!power && id === -1) contact = null
    receiver?.paint?.({ x, y, target, contact, held, power, geometryChanged })
    field.toggleAttribute('data-on', !touch)
    source.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'
    geometryChanged = false
    if (held ? power < 1 : power > 0) queue()
    else if (touch && id === -1) clear()
  }
  function locate(event: PointerEvent) {
    if (!event.isPrimary || !(event.target instanceof win.Element)) return false
    x = event.clientX
    y = event.clientY
    target = event.target
    touch = event.pointerType === 'touch'
    return true
  }
  doc.addEventListener('pointermove', event => {
    if (!locate(event)) return
    if (touch && (!held && Math.hypot(x - startX, y - startY) > 7 || id !== event.pointerId)) { clear(); return }
    if (!touch || held) queue()
  }, passive)
  doc.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !locate(event)) return
    endContact()
    if (!doc.hidden && !limits.some(p => p.matches) && scope(target!)?.canHold?.(target!)) {
      id = event.pointerId
      contact = target
      startX = x
      startY = y
      timer = win.setTimeout(() => { held = true; last = 0; queue() }, 300)
    }
    if (touch) { field.removeAttribute('data-on'); receiver?.clear?.() }
    else queue()
  }, passive)
  win.addEventListener('pointerup', event => {
    if (id !== event.pointerId) return
    endContact()
    last = 0
    if (!touch) locate(event)
    queue()
  }, passive)
  win.addEventListener('pointercancel', clear, passive)
  doc.addEventListener('pointerout', event => { if (!event.relatedTarget && id === -1) clear() }, passive)
  doc.addEventListener('keydown', clear, passive)
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) clear() }, passive)
  win.addEventListener('blur', event => { if (event.target === win) clear() }, passive)
  function refresh() { geometryChanged = true; queue() }
  win.addEventListener('resize', refresh, passive)
  doc.addEventListener('toggle', event => { if (event.target !== field) refresh() }, passive)
  doc.addEventListener('close', refresh, passive)
  doc.addEventListener('scroll', () => { if (touch) clear(); else refresh() }, passive)
  limits.forEach(pref => pref.addEventListener('change', clear, passive))
  return {
    scenes, refresh,
    forget(root: HTMLElement) {
      if (receiver === scenes.get(root) || root === outer) { clear(); receiver = undefined }
      if (root === outer) { field.remove(); outer = null }
      scenes.delete(root)
      if (!scenes.size) { controller.abort(); field.remove(); hubs.delete(doc) }
    },
  }
}

export function mountSceneLight(root: HTMLElement, receiver: Receiver = {}) {
  const doc = root.ownerDocument
  if (!doc.defaultView?.matchMedia || !doc.defaultView.requestAnimationFrame || !doc.elementFromPoint) return () => {}
  let hub = hubs.get(doc)
  if (!hub) { hub = createHub(doc); hubs.set(doc, hub) }
  hub.scenes.set(root, receiver)
  root.setAttribute('data-eu-light-root', '')
  return () => { hub.forget(root); root.removeAttribute('data-eu-light-root') }
}

export function refreshSceneLight(root: HTMLElement) {
  hubs.get(root.ownerDocument)?.refresh()
}
