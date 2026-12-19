// Keep real compositor frames observable on software-rendered Chromium. Only
// the animation clock changes. Input, focus, timers and layout use real time.
export const samplingRate = 0.3
const clocks = new WeakMap()

export async function sampleAnimation(page, run, rate = samplingRate) {
  // Detaching a CDP session resets the page's playback rate to 1, even if the
  // previous rate was restored first. Reuse one session until its target closes.
  if (!clocks.has(page)) clocks.set(page, page.context().newCDPSession(page))
  const session = await clocks.get(page)
  const { playbackRate } = await session.send('Animation.getPlaybackRate')
  try {
    await session.send('Animation.setPlaybackRate', { playbackRate: rate })
    return await run()
  } finally {
    if (!page.isClosed()) await session.send('Animation.setPlaybackRate', { playbackRate })
  }
}

// For tests using page.clock.install(). A busy renderer can take longer
// than a short gesture to process pauseAt after we read its virtual time.
// Jump ahead *before* sending input. This adds no wall-clock wait and
// leaves all measured intervals under the caller's clock.runFor control.
export async function pauseBeforeInput(page) {
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1500))
}
