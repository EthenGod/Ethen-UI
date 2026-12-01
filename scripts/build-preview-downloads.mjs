import { runNpm } from './run-npm.mjs'
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, isAbsolute, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const destination = resolve(root, 'out/downloads')
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
const documents = ['README.md', 'AI_INTEGRATION.md', 'COMPONENTS.md', 'DESIGN.md', 'catalog.json']

// Keep an explicit allowlist: packing the preview output would include its own
// downloads on the next build. Nested exclusions only narrow the named paths.
const includedPaths = Array.isArray(pkg.files)
  ? pkg.files.filter(file => typeof file !== 'string' || !file.startsWith('!**/'))
  : []
if (includedPaths.length === 0 || includedPaths.some(file => {
  if (typeof file !== 'string' || isAbsolute(file) || [...file].some(character => '*!?[]{}'.includes(character))) return true
  const path = relative(root, resolve(root, file)).replaceAll('\\', '/')
  return !path || path === '..' || path.startsWith('../') || path === 'out' || path.startsWith('out/')
})) {
  throw new Error('Preview downloads require an explicit package files allowlist that excludes out/.')
}

const publicFiles = Object.values(pkg.exports).flatMap(entry => typeof entry === 'string' ? [entry] : Object.values(entry))
for (const file of [...publicFiles, ...documents]) {
  if (!existsSync(resolve(root, file))) throw new Error(`Missing ${file}. Run npm run build:lib before building preview downloads.`)
}

mkdirSync(destination, { recursive: true })
const packed = JSON.parse(runNpm(['pack', '--ignore-scripts', '--json', '--pack-destination', destination], {
  cwd: root,
  encoding: 'utf8',
  maxBuffer: 10 * 1024 * 1024,
}))
if (!Array.isArray(packed) || packed.length !== 1) throw new Error('npm pack did not return exactly one package.')
const archive = packed[0]
if (archive.name !== pkg.name || archive.version !== pkg.version || typeof archive.filename !== 'string' || basename(archive.filename) !== archive.filename || !archive.filename.endsWith('.tgz')) {
  throw new Error('npm pack returned unexpected package metadata.')
}
if (!Array.isArray(archive.files) || archive.files.some(file => file.path === 'out' || file.path.startsWith('out/'))) {
  throw new Error('The package archive must not include preview output.')
}
const archivePath = resolve(destination, archive.filename)
if (!existsSync(archivePath)) throw new Error(`npm pack did not create ${archive.filename}.`)

for (const file of documents) copyFileSync(resolve(root, file), resolve(destination, file))
const downloads = [archive.filename, ...documents].map(file => `${file} (${statSync(resolve(destination, file)).size} bytes)`)
console.log(`Created preview downloads:\n${downloads.map(file => '  ' + file).join('\n')}`)
