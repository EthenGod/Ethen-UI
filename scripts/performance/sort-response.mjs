// Diagnostic probes live only in the isolated consumer page. No extra
// geometry reads or mutations in the component, and no changes to its bundle.
// The uninstrumented check-table comparison is the source of renderer costs.
export function installSortProbe() {
  const body = document.querySelector('tbody')
  const button = document.querySelector('.eu-column-sort')
  const row = HTMLTableRowElement.prototype
  const now = () => performance.now()
  const samples = []
  const timings = []
  let current, motion
  const progress = () => motion?.playState === 'running' ? motion.effect.getComputedTiming().progress : null
  const observer = new PerformanceObserver(list => {
    for (const entry of list.getEntries()) {
      if (entry.name === 'keydown') timings.push(entry)
    }
  })
  observer.observe({ type: 'event', durationThreshold: 16 })

  button.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return
    current = {
      key: event.timeStamp, start: now(), progress: progress(),
      readsBefore: 0, readsAfter: 0, moves: 0, animations: 0, motionFrames: 0,
    }
    samples.push(current)
  }, true)
  new MutationObserver(() => {
    const sample = current
    if (!sample) return
    current = null
    sample.update = now()
    const animation = motion
    function frame() {
      const time = now()
      sample.frame ??= time
      const progress = animation?.effect.getComputedTiming().progress
      if (progress > 0 && progress < 1) {
        sample.firstMotion ??= time
        sample.motionFrames++
      }
      if (animation?.playState === 'running') requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }).observe(button.closest('th'), { attributeFilter: ['aria-sort'] })

  for (const name of ['appendChild', 'insertBefore', 'moveBefore']) {
    const move = body[name]
    if (!move) continue
    body[name] = function (...args) {
      if (!current) return move.apply(this, args)
      current.moveStart ??= now()
      const value = move.apply(this, args)
      current.moves++
      current.moveEnd = now()
      return value
    }
  }
  function read(target, method) {
    if (!current) return method.call(target)
    const after = current.moves > 0
    if (after) current.afterStart ??= now()
    else current.beforeStart ??= now()
    const value = method.call(target)
    if (after) {
      current.readsAfter++
      current.afterEnd = now()
      current.firstReadEnd ??= current.afterEnd
    } else {
      current.readsBefore++
      current.beforeEnd = now()
    }
    return value
  }
  for (const owner of [body, row]) {
    const rect = owner.getBoundingClientRect
    owner.getBoundingClientRect = function () { return read(this, rect) }
  }
  // Earlier versions used integer offsets instead of fractional rects.
  for (const name of ['offsetTop', 'offsetHeight']) {
    const { get } = Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)
    Object.defineProperty(row, name, { get() { return read(this, get) }, configurable: true })
  }
  const animate = row.animate
  row.animate = function (...args) {
    if (current) current.planEnd ??= now()
    motion = animate.apply(this, args)
    if (current) {
      current.animations++
      current.launchEnd = now()
    }
    return motion
  }
  window.sortProbe = {
    progress,
    settled: () => !motion || motion.playState === 'finished' || motion.playState === 'idle',
    results: () => {
      observer.disconnect()
      return samples.map(s => {
        const event = timings.find(entry => Math.abs(entry.startTime - s.key) < 1)
        return {
          progress: s.progress, readsBefore: s.readsBefore, readsAfter: s.readsAfter,
          moves: s.moves, animations: s.animations,
          beforeMs: s.readsBefore ? s.beforeEnd - s.beforeStart : 0,
          movesMs: s.moveEnd - s.moveStart,
          firstReadMs: s.firstReadEnd - s.afterStart,
          remainingReadsMs: s.afterEnd - s.firstReadEnd,
          pathsMs: s.planEnd - s.afterEnd,
          launchMs: s.launchEnd - s.planEnd,
          updateMs: s.update - s.start,
          callbackMs: s.frame - s.start, motionFrames: s.motionFrames,
          firstMotionMs: s.firstMotion ? s.firstMotion - s.start : null,
          eventMs: event?.duration ?? null,
        }
      })
    },
  }
}
