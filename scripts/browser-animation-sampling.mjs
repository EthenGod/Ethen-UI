// Keep real compositor frames observable on software-rendered Chromium. Only
// the animation clock changes. Input, focus, timers and layout use real time.
export const samplingRate = 0.3

export async function sampleAnimation(page, run, rate = samplingRate) {
  const session = await page.context().newCDPSession(page)
  try {
    await session.send('Animation.enable')
    const { playbackRate } = await session.send('Animation.getPlaybackRate')
    try {
      await session.send('Animation.setPlaybackRate', { playbackRate: rate })
      return await run()
    } finally {
      await session.send('Animation.setPlaybackRate', { playbackRate })
    }
  } finally {
    await session.detach()
  }
}
