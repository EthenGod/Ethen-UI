import { expect, it } from 'vitest'
import { surfaceChanges } from '../src/glass/surface-changes.js'

function fixture() {
  const table = document.createElement('table')
  const body = table.createTBody(), other = table.createTBody()
  const first = body.insertRow(), last = body.insertRow()
  const cell = first.insertCell()
  const observer = new MutationObserver(() => {})
  observer.observe(table, { childList: true, subtree: true, attributeFilter: ['data-variant', 'data-held'] })
  const take = () => {
    const changes = observer.takeRecords()
    observer.disconnect()
    return changes
  }
  return { body, other, first, last, cell, take }
}

it('skips only adjacent remove/add pairs for the same row in its original body', () => {
  const { body, first, last, take } = fixture()
  body.append(first)
  body.append(last)
  const changes = take()
  expect(changes).toHaveLength(4)
  expect(surfaceChanges(changes)).toHaveLength(0)
})

it('keeps the first insertion, nested edits and transfer to another body in order', () => {
  const { body, other, first, cell, take } = fixture()
  const added = body.insertRow()
  body.prepend(added)
  const button = document.createElement('button')
  cell.append(button)
  body.append(first)
  button.dataset.variant = 'ghost'
  other.append(first)
  const changes = surfaceChanges(take())
  expect(changes.map(record => record.target)).toEqual([body, cell, button, body, other])
  expect(changes[0].addedNodes[0]).toBe(added)
  expect(changes[3].removedNodes[0]).toBe(first)
  expect(changes[4].addedNodes[0]).toBe(first)
})

it('passes through a replacement, a nested move and an actual removal', () => {
  const { body, last, cell, take } = fixture()
  const button = document.createElement('button')
  cell.append(button, document.createElement('span'))
  cell.append(button)
  body.replaceChild(document.createElement('tr'), last)
  body.firstElementChild!.remove()
  const changes = take()
  expect(surfaceChanges(changes)).toBe(changes)
})

it('omits only the temporary text mirror and keeps other edits to the same field', () => {
  const frame = document.createElement('span')
  frame.className = 'eu-textarea-frame'
  const copy = document.createElement('span')
  copy.className = 'eu-textarea-flow'
  const editor = document.createElement('textarea')
  const button = document.createElement('button')
  const observer = new MutationObserver(() => {})
  observer.observe(frame, { childList: true })
  frame.append(copy)
  frame.append(editor)
  copy.remove()
  frame.append(copy, button)
  const changes = surfaceChanges(observer.takeRecords())
  observer.disconnect()
  expect(changes).toHaveLength(2)
  expect(changes[0].addedNodes[0]).toBe(editor)
  expect(Array.from(changes[1].addedNodes)).toEqual([copy, button])
})

it('ignores wrap fragments inside the temporary mirror only', () => {
  const frame = document.createElement('span')
  frame.innerHTML = '<span class="eu-textarea-flow"><span><span></span></span></span>'
  const block = frame.querySelector(':scope > span > span > span')!
  const observer = new MutationObserver(() => {})
  observer.observe(frame, { childList: true, subtree: true })
  const slide = document.createElement('i')
  slide.dataset.copy = '照片'
  block.append(slide)
  block.append(Object.assign(document.createElement('span'), { className: 'eu-reflow-previous' }))
  frame.append(slide)
  block.append(document.createElement('button'))
  const changes = surfaceChanges(observer.takeRecords())
  observer.disconnect()
  expect(changes.map(change => change.target)).toEqual([frame, block])
})

it('keeps the meter and unrelated SVG edits while its own decimal places change', () => {
  const frame = document.createElement('div')
  frame.innerHTML = '<span class="eu-textarea-meter"><svg><g class="eu-meter-digits"><text><tspan>9</tspan></text></g><text>Label</text></svg></span>'
  const meter = frame.firstElementChild!
  const digits = meter.querySelector('g')!
  const label = meter.querySelector('svg > text')!
  const observer = new MutationObserver(() => {})
  observer.observe(frame, { childList: true, subtree: true })
  digits.firstElementChild!.innerHTML = '<tspan>0</tspan>'
  digits.prepend(digits.firstElementChild!.cloneNode(true))
  label.textContent = 'Other'
  meter.remove()
  const changes = surfaceChanges(observer.takeRecords())
  observer.disconnect()
  expect(changes.map(change => change.target)).toEqual([label, frame])
  expect(changes[1].removedNodes[0]).toBe(meter)
})
