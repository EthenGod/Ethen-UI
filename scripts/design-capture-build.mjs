import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { captureOptions } from './design-screenshot.mjs'
import { digest, previewAsset, recordFile } from './preview-build-record.mjs'

// Use the build that actually answered this URL. Older builds have no
// receipt and can still be compared by their entry hashes.
export async function captureBuild(browser, origin, checkout, files, expectedRevision) {
  const source = checkout && resolve(checkout)
  let expected
  if (expectedRevision) {
    assert(source, 'Specify the source checkout for this revision')
    const commit = ref => execFileSync('git', ['-c', 'safe.directory=' + source.replaceAll('\\', '/'),
      '-C', source, 'rev-parse', '--verify', '--end-of-options', ref + '^{commit}'], { encoding: 'utf8' }).trim()
    expected = commit(expectedRevision)
    assert.equal(commit('HEAD'), expected, 'The checkout must match the requested revision')
  }
  const entries = {}, revisions = new Set()
  const probe = await browser.newPage()
  try {
    for (const file of files) {
      const entryUrl = new URL(file, origin)
      const response = await probe.goto(entryUrl.href)
      assert.equal(response?.status(), 200, file)
      const hash = digest(await response.body())
      entries[file] = hash
      if (!source) { revisions.add(null); continue }
      const local = join(source, 'out', file)
      assert.equal(hash, digest(readFileSync(local)), 'The served entry differs from out/' + file)
      const receipt = join(dirname(local), recordFile)
      const build = existsSync(receipt) ? JSON.parse(readFileSync(receipt, 'utf8')) : null
      if (build) {
        assert.equal(build.entry, hash, 'Stale build record for ' + file)
        if (expected) assert.equal(build.revision, expected, 'The build was not produced from the requested clean revision')
        // A static server can return the original HTML with a locally edited
        // chunk. Verify the files the browser would load from this entry.
        await Promise.all(Object.entries(build.assets).map(async ([name, saved]) => {
          assert.match(name, previewAsset)
          const asset = await probe.request.get(new URL(name, entryUrl).href, { maxRedirects: 0 })
          assert.equal(asset.status(), 200, name)
          assert.equal(digest(await asset.body()), saved, 'Served asset differs from the build record: ' + name)
        }))
      }
      revisions.add(build?.revision ?? null)
    }
    assert.equal(revisions.size, 1, 'Rebuild the gallery and fixtures from the same checkout')
    const capture = { platform: process.platform, browser: browser.version(), ...captureOptions }
    return { revision: [...revisions][0], entries, capture }
  } finally { await probe.close() }
}

export function captureLabel(record) {
  if (record.revision) {
    assert.match(record.revision, /^[a-f0-9]{40}$/)
    return record.revision.slice(0, 7)
  }
  if (record.entries) return '构建 ' + digest(JSON.stringify(Object.entries(record.entries).sort())).slice(0, 12)
  return '采集时未记录版本'
}

export function compareBuilds(before, after) {
  // Allow historical receipts without capture metadata.
  if (before.capture && after.capture) {
    assert.deepEqual(before.capture, after.capture, 'Use the same platform, browser, locale and pixel density')
  }
  if (before.revision && after.revision) {
    assert.notEqual(before.revision, after.revision, 'Both recordings point to the same revision')
  } else if (before.entries && after.entries) {
    assert.notDeepEqual(before.entries, after.entries, 'Both recordings point to identical production entries')
  }
}
