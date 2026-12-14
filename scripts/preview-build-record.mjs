import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { previewNoticesFile } from './preview-notices.mjs'

export const recordFile = '.vite/ethen-build.json'
export const digest = bytes => createHash('sha256').update(bytes).digest('hex')
export const previewAsset = /^assets\/[\w.-]+\.[\w]+$/

function cleanRevision(root) {
  const git = args => execFileSync('git', ['-c', 'safe.directory=' + root.replaceAll('\\', '/'), ...args], {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
  }).trim()
  try {
    if (relative(root, git(['rev-parse', '--show-toplevel'])) || git(['status', '--porcelain'])) return null
    return git(['rev-parse', 'HEAD'])
  } catch { return null } // A source archive can also build a preview.
}

/** @returns {import('vite').Plugin} */
export function previewBuildRecord(root = process.cwd()) {
  let startRevision
  return {
    name: 'ethen-preview-build-record',
    apply: 'build',
    buildStart() { startRevision = cleanRevision(root) },
    writeBundle({ dir }, bundle) {
      const entry = 'index.html'
      if (!dir || !bundle[entry]) return
      const file = join(dir, recordFile)
      const previous = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
      const assets = {}
      for (const name of Object.keys(bundle).filter(name => previewAsset.test(name))) {
        assets[name] = digest(readFileSync(join(dir, name)))
      }
      // The gallery shares out/ with offline files, review fixtures and
      // completed captures. Prune only unchanged assets of its own last build.
      const assetDir = join(dir, 'assets')
      if (existsSync(assetDir) && lstatSync(assetDir).isDirectory()) {
        for (const [name, hash] of Object.entries(previous.assets ?? {})) {
          if (!previewAsset.test(name) || Object.hasOwn(assets, name)) continue
          const old = join(dir, name)
          if (existsSync(old) && lstatSync(old).isFile() && digest(readFileSync(old)) === hash) unlinkSync(old)
        }
      }
      const revision = startRevision && startRevision === cleanRevision(root) ? startRevision : null
      mkdirSync(join(dir, '.vite'), { recursive: true })
      const notice = bundle[previewNoticesFile] && digest(readFileSync(join(dir, previewNoticesFile)))
      writeFileSync(file, JSON.stringify({ revision, notice, entry: digest(readFileSync(join(dir, entry))), assets }) + '\n')
    },
  }
}
