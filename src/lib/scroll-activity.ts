// One deadline per series of scroll events instead of one new timer per frame.
export function scrollActivity(win: Window, onIdle: () => void) {
  let until = 0
  let timer: number | undefined

  function check() {
    const remaining = until - win.performance.now()
    if (remaining > 0) {
      timer = win.setTimeout(check, remaining)
      return
    }
    timer = undefined
    onIdle()
  }

  return {
    touch() {
      until = win.performance.now() + 500
      if (timer === undefined) timer = win.setTimeout(check, 500)
    },
    cancel() {
      win.clearTimeout(timer)
      timer = undefined
    },
  }
}
