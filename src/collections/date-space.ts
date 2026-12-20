// Viewport measurements include CSS zoom and ancestor scales. A transform
// on the date ink, grid or selection is expressed in local CSS pixels.
// Keep the fractional used dimensions, especially for short digit slots.
export function localPixels(element: HTMLElement, bounds = element.getBoundingClientRect()) {
  const style = element.ownerDocument.defaultView!.getComputedStyle(element)
  const width = parseFloat(style.width), height = parseFloat(style.height)
  return {
    x: bounds.width > 0 && width > 0 ? width / bounds.width : 1,
    y: bounds.height > 0 && height > 0 ? height / bounds.height : 1,
  }
}
