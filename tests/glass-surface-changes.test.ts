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
