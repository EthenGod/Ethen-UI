import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import Ajv from 'ajv'
import { catalog as generated } from './catalog-data.mjs'
import { cases, coverage } from './design-coverage.mjs'
const read = path => JSON.parse(readFileSync(path, 'utf8'))
const pkg = read('package.json')
const catalog = read('catalog.json')
const validate = new Ajv({ allErrors: true }).compile(read('docs/catalog.schema.json'))
assert(validate(catalog), JSON.stringify(validate.errors))
assert.deepEqual(catalog, generated, 'catalog.json is stale. Run npm run build:catalog.')
assert.equal(catalog.version, pkg.version)
const gestures = read('preview/shell/glass-gesture-policy.json')
assert.deepEqual(Object.keys(gestures.public).sort(), catalog.entries.filter(item => item.library === 'glass').map(item => item.name).sort(),
  'Document the gesture behavior of each glass export in the gallery policy')
assert.deepEqual(coverage.flatMap(([, , names]) => names.split(' ')).sort(), catalog.entries.map(item => item.name).sort(),
  'Assign every public export to one browser review case')
for (const [id] of coverage) assert(cases[id], 'Unregistered browser review case ' + id)
const keys = new Set()
for (const item of catalog.entries) {
  const key = `${item.import}:${item.name}`
  assert(!keys.has(key), `Duplicate ${key}`); keys.add(key)
  for (const path of [item.sourcePath, item.docs, item.examplePath, item.upstreamDocs].filter(Boolean)) {
    // A staged gallery has package sources but shares the toolchain's dependencies.
    const file = path.startsWith('node_modules/') ? resolve(import.meta.dirname, '..', path) : path
    assert(existsSync(file), `Missing ${path} for ${item.name}`)
  }
  for (const css of item.styles) assert(pkg.exports['.' + css.slice(pkg.name.length)], `Unknown stylesheet ${css}`)
}
for (const [subpath, target] of Object.entries(pkg.exports)) {
  if (typeof target !== 'object') { assert(existsSync(target), `Missing ${target}`); continue }
  for (const file of Object.values(target)) assert(existsSync(file), `Missing ${file}`)
  if (subpath.endsWith('.css')) continue
  assert(existsSync(target.types), `Missing types for ${subpath}`)
  const exports = await import(pathToFileURL(resolve(target.import)).href)
  const entry = pkg.name + subpath.slice(1)
  const actual = Object.keys(exports).sort()
  const expected = catalog.entries.filter(item => item.import === entry).map(item => item.name).sort()
  assert.deepEqual(actual, expected, `Catalog/runtime export mismatch for ${entry}`)
}
const registry = read('registry.json')
const ajv = new Ajv({ allErrors: true, strict: false })
ajv.addMetaSchema(ajv.getSchema('http://json-schema.org/draft-07/schema').schema, 'https://json-schema.org/draft-07/schema')
ajv.addSchema(read('docs/schemas/shadcn-registry-item.json'), 'https://ui.shadcn.com/schema/registry-item.json')
const validateRegistry = ajv.compile(read('docs/schemas/shadcn-registry.json'))
assert(validateRegistry(registry), JSON.stringify(validateRegistry.errors))
for (const item of registry.items) for (const file of item.files ?? []) {
  assert(existsSync(file.path), `Missing registry source ${file.path}`)
  const built = read(`registry/items/${item.name}.json`)
  const payload = built.files.find(candidate => candidate.path === file.path)
  assert.equal(payload.content, readFileSync(file.path, 'utf8').replace(/\r\n/g, '\n'), `Stale registry item ${item.name}`)
}
console.log(`Verified ${keys.size} real runtime exports, source paths, docs, style entries and ${registry.items.length} registry items.`)
