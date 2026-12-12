import assert from 'node:assert/strict'

// The cover and its two text lines must sample the same strip of light, even
// though each clips that strip in its own coordinate space.
export async function checkSkeletonSweep(holder, reduced) {
  const samples = await holder.evaluate((node, reduced) => {
    const parts = [...node.querySelectorAll('[data-eu-skeleton-part]')]
    const animations = () => node.getAnimations({ subtree: true }).filter(a => a.animationName)
    const names = parts.map(part => getComputedStyle(part, '::after').animationName)
    if (reduced) return { names, count: animations().length }
    const saved = node.getAttribute('dir')
    function position(t) {
      for (const motion of animations()) {
        motion.pause()
        motion.currentTime = motion.effect.getTiming().duration * t
      }
      return parts.map(part => {
        const cs = getComputedStyle(part, '::after')
        const offset = new DOMMatrixReadOnly(cs.transform).m41
        return part.getBoundingClientRect().left + parseFloat(cs.left) + parseFloat(cs.width) / 2 + offset
      })
    }
    try {
      const count = animations().length
      const ltr = [position(.4), position(.6)]
      node.dir = 'rtl'
      const rtl = [position(.4), position(.6)]
      return { names, count, ltr, rtl }
    } finally {
      if (saved === null) node.removeAttribute('dir')
      else node.dir = saved
      for (const motion of animations()) motion.play()
    }
  }, reduced)
  const name = reduced ? 'none' : 'eu-skeleton-shared-sweep'
  assert.deepEqual(samples.names, [name, name, name])
  assert.equal(samples.count, reduced ? 0 : 3)
  if (!reduced) {
    for (const positions of [...samples.ltr, ...samples.rtl]) {
      assert(Math.max(...positions) - Math.min(...positions) < .5, 'Misaligned skeleton highlights: ' + positions)
    }
    assert(samples.ltr[1][0] > samples.ltr[0][0])
    assert(samples.rtl[1][0] < samples.rtl[0][0])
  }
  return name
}
