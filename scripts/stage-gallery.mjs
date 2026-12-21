// Prepare one static tree for both hosts. out/ can also contain review fixtures,
// offline files and earlier captures, so never copy the directory wholesale.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { runNpm } from './run-npm.mjs'
import { digest, recordFile } from './preview-build-record.mjs'
import { previewNoticesFile } from './preview-notices.mjs'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd()
const revision = git('rev-parse', 'HEAD')
const build = JSON.parse(readFileSync(join('out', recordFile), 'utf8'))
function checkRevision() {
  assert.equal(git('status', '--porcelain'), '', 'Stage from a clean checkout')
  assert.equal(git('rev-parse', 'HEAD'), revision)
  assert.equal(build.revision, revision, 'Rebuild the gallery from this commit first')
}
checkRevision()

// Preserve the normal development tarball. The hosted one ships components,
// build inputs, integration guides and licenses, without audit or test material.
const files = new Set([
  'AGENTS.md', 'AI_INTEGRATION.md', 'CHANGELOG.md', 'COMPONENTS.md', 'DESIGN.md', 'LICENSE',
  'README.md', 'RECIPES.md', 'THIRD-PARTY.md', 'catalog.json', 'docs/catalog.schema.json',
  'index.html', 'package.json', 'registry.json', 'tsconfig.json', 'tsconfig.lib.json',
  'vite.config.ts', 'vite.lib.config.ts',
  ...['build-catalog', 'build-preview-downloads', 'build-registry', 'build-styles', 'catalog-data',
    'catalog', 'catalog-search', 'check-catalog', 'offline-preview', 'preview-build-record', 'preview-notices', 'prepare-fonts', 'run-npm']
    .map(name => 'scripts/' + name + '.mjs'),
])
for (const path of git('ls-files', '-z', '--', 'src', 'preview', 'registry', 'docs/licenses', 'docs/schemas').split('\0')) {
  if (path) files.add(path)
}
for (const path of readdirSync('dist', { recursive: true })) {
  const file = join('dist', path)
  if (!lstatSync(file).isDirectory() && /\.(?:css|d\.ts|js|js\.map)$/.test(path)) files.add(file)
}

mkdirSync('artifacts', { recursive: true })
const work = mkdtempSync(resolve('artifacts/gallery-' + revision.slice(0, 8) + '-'))
const site = join(work, 'out')
// Require the same source and dist/ bytes already installed by npm run verify.
const verified = JSON.parse(readFileSync('artifacts/consumer-check.json', 'utf8'))
assert(verified.passed)
const [packed] = JSON.parse(runNpm(['pack', '--ignore-scripts', '--json', '--pack-destination', work], { encoding: 'utf8' }))
assert.equal(packed.filename, verified.package)
assert.equal(digest(readFileSync(join(work, packed.filename))), verified.packageSha256, 'Run npm run verify again')
function copy(source, dest, expected) {
  assert(lstatSync(source).isFile(), source)
  if (expected) assert.equal(digest(readFileSync(source)), expected, source)
  mkdirSync(dirname(dest), { recursive: true })
  copyFileSync(source, dest)
}
for (const name of files) copy(name, join(work, name))
// The downloaded guides are available both as individual files and in the
// tarball. A repository-only target must resolve at this exact revision.
const guides = ['README.md', 'AI_INTEGRATION.md', 'COMPONENTS.md', 'DESIGN.md']
const shared = new Set([...guides, 'catalog.json'])
for (const guide of guides) {
  const path = join(work, guide)
  const original = readFileSync(path, 'utf8')
  const linked = original.replace(/\]\(([\w./-]+)(#[^)]*)?\)/g, (link, target, fragment = '') => {
    if (shared.has(target)) return link
    assert(!target.includes('..') && !target.startsWith('/'), target)
    git('cat-file', '-e', revision + ':' + target)
    return '](https://github.com/EthenGod/Ethen-UI/blob/' + revision + '/' + target + fragment + ')'
  })
  if (guide === 'AI_INTEGRATION.md') {
    const rules = text => text.slice(text.indexOf('## 补充目标项目的 AGENTS.md'), text.indexOf('## 接入页面'))
    assert(rules(original) && rules(original) === rules(linked), 'Preserve the integration rules verbatim')
  }
  writeFileSync(path, linked)
}
function run(script) {
  execFileSync(process.execPath, [script], { cwd: work, stdio: 'inherit' })
}
run(resolve('scripts/check-catalog.mjs'))
run('scripts/build-preview-downloads.mjs')
run(resolve('scripts/check-consumer.mjs'))

copy('out/index.html', join(site, 'index.html'), build.entry)
assert(build.notice && build.entry && Object.keys(build.assets).length)
copy(join('out', previewNoticesFile), join(site, previewNoticesFile), build.notice)
for (const [name, hash] of Object.entries(build.assets)) {
  assert(hash)
  if (/\.(?:otf|woff2)$/.test(name)) {
    const font = ['open-sans-latin.woff2', 'noto-sans-mono-latin.woff2', 'NotoSansCJKsc-Regular.otf']
      .find(file => name.startsWith('assets/' + file.split('.')[0] + '-'))
    assert(font, name)
    assert.equal(hash, digest(readFileSync(join('src/fonts', font))))
  } else assert(/^assets\/[\w-]+\.(?:js|css|jpg)$/.test(name), name)
  copy(join('out', name), join(site, name), hash)
}
checkRevision()
const hashes = {}
for (const path of readdirSync(site, { recursive: true }).sort()) {
  const file = join(site, path)
  if (lstatSync(file).isFile()) hashes[path.replaceAll('\\', '/')] = digest(readFileSync(file))
}
writeFileSync(join(work, 'gallery.json'), JSON.stringify({ revision, hashes }, null, 2) + '\n')
console.log('Verified gallery:', site)
