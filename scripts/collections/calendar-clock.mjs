// This is a browser fixture. Playwright's page.clock.setFixedTime also
// replaces animation frames, timers and performance.now. Keep them native
// when timing a real hold, drag, spring or interrupted month transition.
export function setCalendarDate(iso) {
  const epoch = Date.parse(iso)
  if (!Number.isFinite(epoch)) throw new RangeError('Invalid gallery test date')
  if (window.__setCalendarEpoch) return window.__setCalendarEpoch(epoch)

  const NativeDate = Date
  let time = epoch
  const now = () => time
  window.__setCalendarEpoch = value => { time = value }
  window.Date = new Proxy(NativeDate, {
    apply() { return new NativeDate(time).toString() },
    construct(target, args, newTarget) {
      return Reflect.construct(target, args.length ? args : [time], newTarget)
    },
    get(target, key, receiver) {
      return key === 'now' ? now : Reflect.get(target, key, receiver)
    },
  })
}
