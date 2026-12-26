import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { holdExit, resumePopup } from './popup.mjs'
import { setCalendarDate } from './calendar-clock.mjs'

export async function checkDates({ page, touch, card, click, popup, contained }) {
  const dates = card('dates')
  const launch = dates.locator('.eu-date-open')
  // On narrow fields the centre of the full trigger is a date segment.
  const calendarIcon = launch.locator('svg')
  const parts = dates.locator('.eu-date-part[role=spinbutton]')
  assert.deepEqual(await parts.evaluateAll(nodes => nodes.map(el => el.offsetHeight >= 44 && el.offsetWidth >= 28)),
    [true, true, true])
  const field = dates.locator('.eu-date-control')
  // Numeric values must not resize the editing face or push a separator.
  // Use local coordinates so a glass press moving the field is immaterial.
  const dateSlots = () => field.locator('.eu-date-part').evaluateAll(nodes =>
    nodes.map(node => {
      const slot = node.closest('.eu-date-slot') ?? node
      return [slot.offsetLeft, slot.offsetWidth]
    }))
  const slots = await dateSlots()
  await field.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const box = await field.boundingBox()
  for (const dy of [6, 18]) {
    const y = box.y + box.height + dy
    if (touch) await page.touchscreen.tap(box.x + 18, y)
    else await page.mouse.click(box.x + 18, y)
    await expect(parts.first()).not.toBeFocused()
  }
  const restingEdge = await field.evaluate(el => getComputedStyle(el).boxShadow)
  // Blank padding and date separators belong to the calendar trigger.
  const slash = await field.locator('[data-type=literal]').first().boundingBox()
  for (const [x, y] of [[box.x + 4, box.y + 22], [slash.x + slash.width / 2, slash.y + slash.height / 2],
    [box.x + 24, box.y + 4]]) {
    if (touch) await page.touchscreen.tap(x, y)
    else await page.mouse.click(x, y)
    await contained()
    await page.keyboard.press('Escape')
    await expect(popup).toHaveCount(0)
  }
  await click(parts.last())
  await expect(parts.last()).toBeFocused()
  await expect(popup).toHaveCount(0)
  if (!touch) {
    // Sample a real 10 → 11 at mid-fade before a slow browser can finish it.
    const dayPart = parts.last()
    await page.keyboard.type('10')
    await expect(dayPart).toHaveAttribute('aria-valuenow', '10')
    const ink = field.locator('.eu-date-ink').last()
    await expect(ink.locator(':scope > span')).toHaveCount(0)
    // A scaled RTL host must keep the outgoing units aligned with their
    // original ink, to the right of the tens throughout the blend.
    await ink.evaluate(el => {
      el.parentElement.style.scale = '.8'
      el.parentElement.dir = 'rtl'
      const text = new Range()
      text.selectNodeContents(el.previousElementSibling)
      el.right = text.getBoundingClientRect().right - el.getBoundingClientRect().left
      const observer = new MutationObserver(() => {
        if (!el.childElementCount) return
        observer.disconnect()
        const moves = el.getAnimations({ subtree: true })
        for (const move of moves) {
          move.pause()
          move.currentTime = Number(move.effect.getTiming().duration) / 2
        }
      })
      observer.observe(el, { childList: true })
    })
    await page.keyboard.press('ArrowUp')
    await expect(dayPart).toHaveAttribute('aria-valuenow', '11')
    const sample = await ink.evaluate(el => {
      const [old, next] = el.children
      const [fixed, outgoing] = old.children
      const [kept, incoming] = next.children
      const alpha = glyph => Number(getComputedStyle(glyph).opacity)
      const left = glyph => glyph.getBoundingClientRect().left
      const mid = [alpha(kept), alpha(outgoing), alpha(incoming)]
      const x = left(kept)
      const start = left(fixed)
      const error = outgoing.getBoundingClientRect().right - el.getBoundingClientRect().left - el.right
      for (const move of el.getAnimations({ subtree: true })) move.finish()
      const end = left(kept)
      const ordered = start < left(outgoing) && end < left(incoming)
      el.parentElement.style.removeProperty('scale')
      el.parentElement.removeAttribute('dir')
      return { mid, start, x, end, error, ordered }
    })
    assert(sample.ordered && Math.abs(sample.error) < 1, JSON.stringify(sample))
    assert.equal(sample.mid[0], 1)
    assert(sample.mid.slice(1).every(v => Math.abs(v - .5) < .02), JSON.stringify(sample))
    if (Math.abs(sample.start - sample.end) > .5)
      assert((sample.x - sample.start) * (sample.x - sample.end) < 0, JSON.stringify(sample))
    // Interrupt each blend mid-flight, including a reversal. No stale
    // layers, dimmed tens or blank units even when events outpace frames.
    await page.keyboard.type('20')
    await expect(dayPart).toHaveAttribute('aria-valuenow', '20')
    await expect(ink.locator(':scope > span')).toHaveCount(0)
    await ink.evaluate(el => {
      const observer = new MutationObserver(() => {
        const moves = el.getAnimations({ subtree: true })
        for (const move of moves) {
          move.pause()
          move.currentTime = Number(move.effect.getTiming().duration) / 3
        }
      })
      observer.observe(el, { childList: true })
      el.stopSampling = () => {
        observer.disconnect()
        for (const move of el.getAnimations({ subtree: true })) move.finish()
        delete el.stopSampling
      }
    })
    for (const [index, key] of ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown'].entries()) {
      await page.keyboard.press(key)
      const frame = await ink.evaluate(el => {
        const rows = Array.from(el.children)
        const alpha = digit => getComputedStyle(digit).visibility === 'hidden' ? 0 : Number(getComputedStyle(digit).opacity)
        return [rows.length, alpha(rows.at(-1).firstChild), rows.reduce((sum, row) => sum + alpha(row.lastChild), 0),
          alpha(rows.at(-1).lastChild)]
      })
      assert(frame[0] === 2 && frame[1] === 1 && Math.abs(frame[2] - 1) < .01, JSON.stringify(frame))
      if (index) assert(frame[3] > .5 && frame[3] < .94, 'expected a readable blend: ' + frame)
    }
    await ink.evaluate(el => el.stopSampling())
    await expect(dayPart).toHaveAttribute('aria-valuenow', '20')
    await expect(ink.locator(':scope > span')).toHaveCount(0)
    // Consecutive wheel packets can arrive before the browser paints.
    // The field and tear-off must follow each step without skipping the blend.
    const { steps, blends } = await dayPart.evaluate(el => {
      const layers = [el.nextElementSibling, el.closest('.eu-example-dates').querySelector('strong .eu-date-ink')]
      const alpha = glyph => Number(getComputedStyle(glyph).opacity)
      const steps = [-24, -16, -62, -51, -40, 11, 29, 51, 62, 40].map((deltaY, i) => {
        const before = el.getAttribute('aria-valuenow')
        const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY })
        Object.defineProperty(event, 'timeStamp', { value: 16 * i })
        el.dispatchEvent(event)
        const value = el.getAttribute('aria-valuenow')
        const readable = layers.every(layer => {
          if (value === before) return true
          const [old, next] = layer.children
          const digit = next?.lastElementChild
          return digit?.dataset.digit === value.at(-1) && old.lastElementChild.dataset.digit === before.at(-1) &&
            (i === 1 || (alpha(digit) >= .5 && alpha(digit) <= .68))
        })
        return event.defaultPrevented && readable ? Number(value) : null
      })
      const blends = layers.map(layer => {
        const moves = layer.getAnimations({ subtree: true })
        const center = node => {
          const box = node.getBoundingClientRect()
          return box.y + box.height / 2
        }
        const baseline = center(layer.previousElementSibling)
        const frames = [0, 35, 75, 150].map(t => {
          for (const move of moves) {
            move.pause()
            move.currentTime = t
          }
          const [old, next] = layer.children
          const drift = Math.max(...[old, next].map(row => Math.abs(center(row.lastElementChild) - baseline)))
          return [alpha(next.firstElementChild), alpha(old.lastElementChild), alpha(next.lastElementChild), drift]
        })
        for (const move of moves) move.finish()
        return frames
      })
      return { steps, blends }
    })
    assert.deepEqual(steps, [20, 21, 22, 23, 24, 24, 23, 22, 21, 20])
    for (const frames of blends) {
      assert(frames.every(([tens, old, next]) => tens === 1 && Math.abs(old + next - 1) < .01), JSON.stringify(frames))
      assert(frames.every(([, , , drift]) => drift < .1), 'vertical digit drift: ' + JSON.stringify(frames))
      const [a, b, c, end] = frames.map(frame => frame[2])
      assert(.5 <= a && a < b && b < .9 && b < c && c < end && end === 1, JSON.stringify(frames))
    }
    await expect(ink.locator(':scope > span')).toHaveCount(0)
    for (const day of ['12', '21', '31', '01', '18']) {
      await page.keyboard.type(day)
      await expect(parts.last()).toHaveAttribute('aria-valuenow', String(Number(day)))
      assert.deepEqual(await dateSlots(), slots)
      const shift = await parts.last().evaluate(el => {
        const text = document.createRange()
        text.selectNodeContents(el)
        const box = el.getBoundingClientRect(), ink = text.getBoundingClientRect()
        return ink.left + ink.width / 2 - (box.left + box.width / 2) - parseFloat(getComputedStyle(el).textIndent) / 2
      })
      assert(Math.abs(shift) <= .5, 'day text left its slot centre: ' + shift)
    }
  }
  if (touch) await page.touchscreen.tap(6, 12)
  else await page.mouse.click(6, 12)
  await expect(parts.last()).not.toBeFocused()
  await expect(field).toHaveCSS('box-shadow', restingEdge)
  await click(calendarIcon)
  await contained()
  if (touch) await page.touchscreen.tap(6, 12)
  else await page.mouse.click(6, 12)
  await expect(popup).toHaveCount(0)
  await expect(launch).not.toHaveAttribute('data-focus-visible', 'true')
  await expect(field).toHaveCSS('box-shadow', restingEdge)
  await click(parts.first())
  await expect(parts.first()).toBeFocused()
  if (!touch) {
    await page.keyboard.press('Tab')
    await expect(parts.nth(1)).toBeFocused()
    assert.deepEqual(await dateSlots(), slots)
    await page.keyboard.press('ArrowDown')
    assert.deepEqual(await dateSlots(), slots)
    await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-11-18')
    await page.keyboard.press('ArrowUp')
    await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-12-18')
    await parts.nth(1).hover()
    await page.mouse.wheel(0, 100)
    await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-11-18')
    await page.mouse.wheel(0, -100)
    await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-12-18')
  }
  // The gap after the last segment and the trailing icon share a trigger.
  assert((await launch.boundingBox()).width > 44)
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const grid = document.querySelector('.eu-collection-popup .eu-month-grid')
      if (!grid?.querySelector('.eu-day[data-selected]')) return
      observer.disconnect()
      grid.initial = grid.getAnimations({ subtree: true })
        .map(move => move.animationName).filter(name => name === 'eu-days-in' || name === 'eu-date-arrive')
    })
    observer.observe(document.body, { childList: true, subtree: true })
  })
  await click(calendarIcon)
  await contained()
  assert.deepEqual(await popup.locator('.eu-month-grid').evaluate(grid => grid.initial), touch ? [] : ['eu-days-in'])
  const selected = popup.locator('.eu-day[data-selected]')
  await expect(selected).toHaveText('18')
  const heading = popup.locator('.eu-month-title')
  const options = popup.locator('.eu-month-options button')
  await expect(selected).toHaveAttribute('data-today', 'true')
  assert.equal(await selected.locator('span').evaluate(el => getComputedStyle(el, '::after').width), '4px')
  await expect(heading.locator('svg')).toHaveCount(0)
  const heightBefore = await popup.evaluate(el => el.offsetHeight)
  if (!touch) {
    await heading.hover()
    // The year changes position between "12月" and "1月". Pause the first
    // move so the reverse turn has to start at the painted position.
    const watchYear = pause => heading.evaluate((el, pause) => {
      const before = el.textContent
      const center = () => {
        const box = el.querySelector('[data-part=year]').getBoundingClientRect()
        return box.left + box.width / 2 - el.getBoundingClientRect().left
      }
      const x = center()
      el.yearJump = null
      const observer = new MutationObserver(() => {
        if (el.textContent === before) return
        observer.disconnect()
        const move = el.querySelector('[data-part=year]').getAnimations()[0]
        if (move) move.currentTime = 0
        el.yearJump = Math.abs(center() - x)
        if (move && pause) {
          move.pause()
          move.currentTime = 45
        }
      })
      observer.observe(el, { childList: true, subtree: true, characterData: true })
    }, pause)
    const checkYear = async () => {
      const jump = await heading.evaluate(el => el.yearJump)
      assert(jump != null && jump < 1, 'year jumped by ' + jump + 'px')
    }
    await watchYear(true)
    await popup.evaluate(el => {
      const original = el.querySelector('.eu-day[data-selected]').getBoundingClientRect()
      const observer = new MutationObserver(() => {
        const tile = el.querySelector('[data-departing]')
        if (!tile) return
        observer.disconnect()
        const animation = tile.getAnimations()[0]
        el.arrival = el.querySelector('.eu-month-grid').getAnimations({ subtree: true })
          .map(move => move.animationName).filter(name => name === 'eu-days-in' || name === 'eu-date-arrive')
        el.departure = [0, 65].map(ms => {
          animation.currentTime = ms
          const rect = tile.getBoundingClientRect()
          return [rect.left - original.left, rect.top - original.top]
        })
        animation.currentTime = 0
      })
      observer.observe(el, { subtree: true, childList: true })
    })
    await page.mouse.wheel(0, 100)
    await expect(heading).toHaveText('2027年1月')
    const { arrival, departure } = await popup.evaluate(el => ({ arrival: el.arrival, departure: el.departure }))
    assert(arrival?.length >= 28 && arrival.every(name => name === 'eu-date-arrive'), 'page turn lost its individual ink')
    assert(departure?.every(([, y]) => Math.abs(y) < 1) && departure[1][0] < -1, JSON.stringify(departure))
    await checkYear()
    await watchYear(false)
    await page.mouse.wheel(0, -100)
    await expect(heading).toHaveText('2026年12月')
    await checkYear()
    await heading.press('Enter')
    await expect(options.last()).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await expect(options.nth(10)).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(heading).toBeFocused()
    await expect(selected).toHaveText('18')
  }
  // Capture each direction from rest. The inert day grid stays mounted while
  // the year is open, so wait for the actual view change before seeking.
  const calendar = popup.locator('.eu-calendar')
  if (!touch) await calendar.evaluate(el => { el.style.scale = '.84' })
  async function changeView(trigger, folding) {
    await expect(popup.locator('.eu-month-edge')).toHaveCount(0)
    await popup.evaluate((el, folding) => {
      el.reveal = null
      const font = node => {
        const style = getComputedStyle(node)
        return [style.fontVariantNumeric, style.fontWeight, style.color].join('/')
      }
      const first = !folding && font(el.querySelector('.eu-month-options button span'))
      const observer = new MutationObserver(() => {
        const grid = el.querySelector('.eu-month-grid')
        if (!grid || !!grid.closest('[inert]') !== folding) return
        observer.disconnect()
        const edge = el.querySelector('.eu-month-edge')
        if (!edge) { el.reveal = 'instant'; return }
        const label = el.querySelector(folding ? '.eu-month-options [aria-pressed=true] span' : '[data-part=month]')
        const moves = el.getAnimations({ subtree: true })
        if (!folding) {
          const names = el.querySelector('.eu-month-names')
          const fades = moves.filter(move => move.animationName === 'eu-month-away')
          if (!names || font(names.firstElementChild) !== first ||
              fades.length !== 1 || fades[0].effect.target !== names) {
            el.reveal = 'month names changed ink or split their fade'
            return
          }
        }
        // The shared initial fade and ordinary paging must both be gone
        // before the first frame of a fold or unfold is presented.
        if (moves.some(move => ['eu-days-in', 'eu-date-arrive'].includes(move.animationName))) {
          el.reveal = 'overlapping arrivals'
          return
        }
        el.reveal = [0, 150, 340].map(ms => {
          for (const animation of moves) animation.currentTime = ms
          return [edge.getBoundingClientRect().width, label.getBoundingClientRect().top, Number(getComputedStyle(grid).opacity)]
        })
        for (const animation of moves) animation.finish()
        if (folding) {
          const ink = label.getBoundingClientRect(), target = edge.getBoundingClientRect()
          el.error = Math.max(...['top', 'right', 'bottom', 'left'].map(side => Math.abs(ink[side] - target[side])))
        }
      })
      observer.observe(el, { childList: true, subtree: true })
    }, folding)
    await click(trigger)
    await expect(heading).toHaveText(folding ? '2026年' : '2026年12月')
    const frames = await popup.evaluate(el => el.reveal)
    if (touch) return assert.equal(frames, 'instant')
    assert(Array.isArray(frames), 'unexpected title or current-month transition: ' + frames)
    if (folding) {
      const error = await popup.evaluate(el => el.error)
      assert(error < 1, 'fold missed the selected month by ' + error + 'px')
      frames.reverse()
    }
    for (let i = 1; i < frames.length; i++) {
      const [width, y, opacity] = frames[i]
      assert(width > frames[i - 1][0] && y < frames[i - 1][1] && opacity > frames[i - 1][2], JSON.stringify(frames))
    }
  }
  await changeView(heading, true)
  await expect(options).toHaveCount(12)
  assert(Math.abs(heightBefore - await popup.evaluate(el => el.offsetHeight)) <= 1)
  await changeView(heading, false)
  await changeView(heading, true)
  await changeView(options.last(), false)
  await click(heading)
  await expect(popup.locator('.eu-month-edge')).toHaveCount(0)
  if (!touch) {
    // Pause a real click half-way so even a slow compositor has to hand
    // the next click to the still visible months, never the days below.
    const cursor = popup.locator('.eu-month-cursor')
    const freeze = async ms => {
      await popup.evaluate((root, ms) => {
        const observer = new MutationObserver(() => {
          const marker = root.querySelector('.eu-month-cursor')
          if (!marker || marker === root.marker) return
          observer.disconnect()
          root.marker = marker
          const flight = marker.getAnimations()[0]
          flight.pause()
          flight.currentTime = ms
        })
        observer.observe(root, { childList: true, subtree: true })
      }, ms)
    }
    await freeze(45)
    await options.nth(10).click()
    const before = await cursor.boundingBox()
    const left = async index => (await options.nth(index).boundingBox()).x
    assert(before && before.x > await left(10) + 4 && before.x < await left(11) + 4)
    await freeze(0)
    await options.nth(9).click()
    const after = await cursor.boundingBox()
    assert(after && Math.abs(after.x - before.x) < 1, 'month movement restarted from rest')
    await expect(popup.locator('.eu-day-view')).toHaveAttribute('inert', '')
    await cursor.evaluate(el => el.getAnimations()[0].play())
    await expect(heading).toHaveText('2026年10月')
    await expect(cursor).toHaveCount(0)
    await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-12-18')
    await heading.click()
    await expect(options).toHaveCount(12)
    await expect(popup.locator('.eu-month-edge')).toHaveCount(0)
    await freeze(55)
    await options.nth(10).click()
    await page.keyboard.press('Escape')
    await expect(cursor).toHaveCount(0)
    await expect(heading).toHaveText('2026年10月')
    // Turning off motion should honour a choice, unlike an explicit Escape.
    // Freeze it in flight to prevent a slow renderer finishing it first.
    await heading.click()
    await expect(popup.locator('.eu-month-edge')).toHaveCount(0)
    await freeze(55)
    await options.nth(3).press('Enter')
    await expect(cursor).toHaveCount(1)
    try {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await expect(heading).toHaveText('2026年4月')
      await expect(cursor).toHaveCount(0)
      await expect(popup.locator('.eu-month-edge')).toHaveCount(0)
      await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-12-18')
    } finally {
      await page.emulateMedia({ reducedMotion: 'no-preference' })
    }
    await heading.click()
    await options.last().click()
    await expect(heading).toHaveText('2026年12月')
    await heading.click()
    await expect(popup.locator('.eu-month-edge')).toHaveCount(0)
  }
  if (!touch) await calendar.evaluate(el => el.style.removeProperty('scale'))
  await options.last().evaluate(el => {
    const observer = new MutationObserver(() => {
      observer.disconnect()
      const label = el.querySelector('span')
      const slide = label.getAnimations().find(a => a.effect.getKeyframes().some(k => k.translate))
      if (!slide) return
      slide.currentTime = 90
      el.travel = label.getBoundingClientRect().left - el.getBoundingClientRect().left - el.clientLeft
      slide.currentTime = 0
    })
    observer.observe(el, { attributes: true, attributeFilter: ['aria-pressed'] })
  })
  await click(popup.locator('.eu-month-header button').last())
  await expect(heading).toHaveText('2027年')
  // The visually hidden next-page button must not flip the inactive day grid.
  const application = popup.getByRole('application')
  await expect(application).toHaveAccessibleName('2027年')
  await expect(application.getByRole('button', { name: '下一页' })).toHaveCount(0)
  await expect(application.getByRole('heading', { name: /12月/ })).toHaveCount(0)
  const travel = await options.last().evaluate(el => el.travel)
  if (touch) assert.equal(travel, undefined)
  else assert(travel < -3, String(travel))
  await click(options.nth(1))
  await expect(heading).toHaveText('2027年2月')
  await expect(application).toHaveAccessibleName('2027年2月')
  await expect(application.getByRole('button', { name: '下一页' }).first()).toBeVisible()
  await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-12-18')
  await click(heading)
  await click(popup.locator('.eu-month-header button').first())
  await click(options.last())
  await expect(heading).toHaveText('2026年12月')
  if (touch) await click(popup.locator('.eu-day').filter({ hasText: /^19$/ }))
  else {
    await expect(selected).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Enter')
  }
  await expect(popup).toHaveCount(0)
  await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-12-19')
  await click(calendarIcon)
  await expect(popup).toBeVisible()
  if (!touch) await holdExit(popup)
  await popup.evaluate(el => {
    const observer = new MutationObserver(() => {
      if (!el.isConnected || !el.hasAttribute('data-exiting')) return
      const day = el.querySelector('[data-day-slide]')
      if (!day) return
      observer.disconnect()
      document.documentElement.dataset.dayTravel = day.style.getPropertyValue('--eu-day-x')
    })
    observer.observe(el, { attributes: true, subtree: true })
  })
  await click(popup.locator('.eu-day:not([data-outside-month])').filter({ hasText: /^16$/ }))
  if (!touch) {
    await expect(popup).toHaveAttribute('data-exiting')
    await expect(popup.locator('[data-day-slide]')).toHaveCount(0)
    await resumePopup(popup, calendarIcon)
    await expect(selected).toBeFocused()
    const hover = popup.locator('.eu-day:not([data-outside-month]) > span').filter({ hasText: /^17$/ })
    assert.match(await hover.evaluate(el => getComputedStyle(el, '::before').transitionProperty), /background-color/)
    await page.keyboard.press('Escape')
  }
  await expect(popup).toHaveCount(0)
  const distance = await page.locator('html').getAttribute('data-day-travel')
  if (touch) assert.equal(distance, null)
  else assert(parseFloat(distance) > 60, 'selection did not travel to the 16th')
  await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-12-16')
  await click(calendarIcon)
  if (!touch) {
    // Reuse the same portal before its exit completes. The opener becomes
    // inert again, and this is not a fresh mount that will run autofocus.
    await expect(selected).toBeFocused()
    await page.keyboard.press('ArrowRight')
    const next = popup.locator('.eu-day[tabindex="0"]')
    await expect(next).toHaveText('17')
    await holdExit(popup)
    await page.keyboard.press('Escape')
    await resumePopup(popup, calendarIcon)
    await expect(next).toBeFocused()
    await expect(next).toHaveText('17')
  }
  await page.keyboard.press('Escape')
  await expect(popup).toHaveCount(0)
  await expect(launch).toBeFocused()
  await expect(launch).toHaveAttribute('data-focus-visible', 'true')
  // A newly mounted gallery example starts at local today, including a
  // leap day. The existing field retains the user's own selection.
  await page.evaluate(setCalendarDate, '2028-02-28T17:00:00Z')
  await click(dates.locator('footer button'))
  const modal = page.getByRole('dialog', { name: '日历与日期选择', exact: true })
  const month = modal.locator('.eu-calendar')
  await expect(month.locator('[data-selected]')).toHaveText('29')
  await expect(modal.locator('input[hidden][name=opening]')).toHaveValue('2028-02-29')
  await click(month.locator('.eu-month-header button').last())
  await expect(month.locator('.eu-month-header')).toContainText('2028年3月')
  await click(month.locator('.eu-day').filter({ hasText: /^12$/ }))
  await expect(modal.locator('input[hidden][name=opening]')).toHaveValue('2028-03-12')
  if (!touch) {
    // Freeze the inline selection between cells and turn back before it
    // arrives. Compare the painted pseudo-element, not the cell positions.
    await month.evaluate(grid => {
      grid.style.scale = '.875'
      grid.handoff = []
      const observer = new MutationObserver(() => {
        const span = grid.querySelector('[data-day-slide]')
        const slide = span?.getAnimations({ subtree: true }).find(a => a.animationName === 'eu-day-slide')
        if (!slide) return
        slide.pause()
        slide.currentTime = grid.handoff.length ? 0 : 58
        const rect = span.getBoundingClientRect()
        const style = getComputedStyle(span, '::before')
        const matrix = new DOMMatrixReadOnly(style.transform)
        // The whole month's ink can still be arriving from the previous
        // page turn. Use a non-selected day in the same frame as the origin
        // so that only a discontinuity in the selection counts as a jump.
        const origin = grid.querySelector('.eu-day:not([data-outside-month]) > span').getBoundingClientRect()
        grid.handoff.push([rect.left - origin.left + matrix.m41 * .875,
          rect.top - origin.top + matrix.m42 * .875, Number(style.opacity)])
        if (grid.handoff.length === 2) {
          observer.disconnect()
          slide.play()
        }
      })
      observer.observe(grid, { subtree: true, attributes: true, attributeFilter: ['data-day-slide'] })
    })
    for (const day of ['14', '12']) {
      await month.locator('.eu-day:not([data-outside-month])').filter({ hasText: new RegExp('^' + day + '$') }).click()
    }
    const [from, to] = await month.evaluate(el => {
      el.style.removeProperty('scale')
      return el.handoff
    })
    assert(from && to && Math.hypot(from[0] - to[0], from[1] - to[1]) < 1 &&
      Math.abs(from[2] - to[2]) < .02, JSON.stringify({ from, to }))
    await expect(modal.locator('input[hidden][name=opening]')).toHaveValue('2028-03-12')
  }
  // The field can update the mounted calendar too. Its tab stop follows
  // the new date without moving focus away from the segment being edited.
  for (const [unit, key, iso, title] of [
    ['day', 'ArrowUp', '2028-03-13', '2028年3月'],
    ['month', 'ArrowDown', '2028-02-13', '2028年2月'],
    ['year', 'ArrowDown', '2027-02-13', '2027年2月'],
  ]) {
    const part = modal.locator('.eu-date-part[data-type=' + unit + ']')
    await part.press(key)
    await expect(modal.locator('input[hidden][name=opening]')).toHaveValue(iso)
    await expect(month.locator('.eu-month-title')).toHaveAccessibleName(title)
    await expect(month.locator('.eu-day[tabindex="0"][data-selected]')).toHaveText('13')
    await expect(part).toBeFocused()
  }
  await click(modal.locator('.eu-date-open svg'))
  await contained()
  await page.keyboard.press('Escape')
  await expect(popup).toHaveCount(0)
  await expect(modal).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(modal).toHaveCount(0)
  await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2026-12-16')
  if (!touch) {
    await page.setViewportSize({ width: 390, height: 420 })
    await launch.evaluate(node => node.scrollIntoView({ block: 'center' }))
    await click(calendarIcon)
    await contained()
    const height = () => popup.evaluate(el => el.clientHeight)
    const before = await height()
    // Move from five weeks in December to six in May (zh-CN).
    for (let i = 0; i < 5; i++) await click(popup.locator('.eu-month-header button').last())
    await expect(popup.locator('.eu-month-header')).toContainText('2027年5月')
    assert(Math.abs(before - await height()) <= 1)
    assert(await popup.evaluate(el => el.scrollHeight <= el.clientHeight + 1))
    await click(popup.locator('.eu-day:not([data-outside-month])').filter({ hasText: /^31$/ }))
    await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2027-05-31')
    await expect(popup).toHaveCount(0)
    // Reverse before the first paint, then after entry has started.
    // The moving day must be painted and the whole popup must unmount.
    for (const [day, delay] of [['28', 0], ['29', 80]]) {
      await launch.evaluate((button, { day, delay }) => {
        button.travelled = false
        const observer = new MutationObserver(() => {
          const panel = document.querySelector('.eu-collection-popup')
          const cells = panel?.querySelectorAll('.eu-day:not([data-outside-month])')
          const next = cells && [...cells].find(el => el.textContent === day)
          if (!next) return
          observer.disconnect()
          panel.addEventListener('animationstart', event => {
            if (event.animationName === 'eu-day-slide') button.travelled = true
          })
          if (delay) setTimeout(() => next.click(), delay)
          else next.click()
        })
        observer.observe(document.body, { childList: true, subtree: true })
      }, { day, delay })
      await click(calendarIcon)
      await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2027-05-' + day)
      await expect(popup).toHaveCount(0)
      assert(await launch.evaluate(button => button.travelled && !button.closest('[inert]')),
        'early pick did not animate or release the background after ' + delay + 'ms')
    }
    // Changing the system preference can cancel a pending exit. The
    // confirmed value must survive and leave the background interactive.
    await click(calendarIcon)
    await click(popup.locator('.eu-day:not([data-outside-month])').filter({ hasText: /^30$/ }))
    try {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await expect(popup).toHaveCount(0)
      await expect(dates.locator('input[hidden][name=opening]')).toHaveValue('2027-05-30')
      assert(await launch.evaluate(node => !node.closest('[inert]') && document.documentElement.style.overflow !== 'hidden'))
    } finally {
      await page.emulateMedia({ reducedMotion: 'no-preference' })
    }
  }
}
