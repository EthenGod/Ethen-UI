// Copy the selected upstream sources from an exact npm ci installation.
// No network, transpilation, code execution or writes in check mode.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, posix } from 'node:path'

const parts = {
  icons: 'lucide-react',
  motion: 'framer-motion',
  panels: 'react-resizable-panels',
  classes: 'tailwind-merge',
}
const [action, selected, ...extra] = process.argv.slice(2)
assert(!extra.length && ['check', 'update'].includes(action) && (!selected || Object.hasOwn(parts, selected)),
  'Use npm run vendor:check or npm run vendor:update -- icons|motion|panels|classes')
assert(action !== 'update' || selected, 'Choose exactly one module to update')
const read = file => readFileSync(file, 'utf8')
const json = file => JSON.parse(read(file))
const hash = text => createHash('sha256').update(text).digest('hex')
const lock = json('package-lock.json').packages
const pkg = json('package.json')
const sorted = obj => Object.fromEntries(Object.keys(obj).sort().map(key => [key, obj[key]]))

// Derive the icon selection from the same named imports used by both galleries and the library.
function usedIcons() {
  const names = new Set()
  for (const dir of ['src', 'preview']) {
    for (const file of readdirSync(dir, { recursive: true })) {
      if (!/\.tsx?$/.test(file) || /^vendor[/\\]/.test(file)) continue
      const source = read(dir + '/' + file)
      for (const [, members] of source.matchAll(/import\s*{([^{}]*)}\s*from\s*['"][^'"]*\/vendor\/icons\/index\.js['"]/g)) {
        for (const member of members.split(',')) {
          const name = member.trim().split(/\s+as\s+/)[0]
          if (name && !name.startsWith('type ')) names.add(name)
        }
      }
    }
  }
  assert(names.size, 'No Lucide icons found')
  return [...names].sort()
}

for (const part of selected ? [selected] : Object.keys(parts)) {
  const name = parts[part]
  const root = 'node_modules/' + name
  const dir = 'src/vendor/' + part + '/'
  for (const folder of ['src', 'src/vendor', 'src/vendor/' + part]) {
    assert(!lstatSync(folder, { throwIfNoEntry: false })?.isSymbolicLink(), 'Unexpected symlink at ' + folder)
  }
  const { version, resolved, integrity, license } = lock[root]
  assert.equal(pkg.dependencies[name] ?? pkg.devDependencies[name], version, name + ' must be pinned')
  assert.equal(json(root + '/package.json').version, version, 'Run npm ci first')
  assert.equal(license, part === 'icons' ? 'ISC' : 'MIT', 'Review the upstream license')
  const outputs = new Map()
  const inputs = {}
  const shared = {}
  const source = file => {
    assert(!file.startsWith('/') && !file.split('/').includes('..'))
    const raw = read(root + '/' + file)
    inputs[file] = hash(raw)
    return raw.replace(/\r\n/g, '\n').replace(/^\/\/# sourceMappingURL=.*$/gm, '').trimEnd() + '\n'
  }
  const bridge = (file, symbol) => {
    // These contexts must be identical to the host's, including across React portals.
    shared[file] = symbol
    outputs.set(file, 'export { ' + symbol + " } from '" + name + "'\n")
  }
  const prefix = { classes: 'src/lib/', icons: 'dist/esm/', motion: 'dist/es/' }[part]
  function copy(file) {
    if (outputs.has(file)) return
    let contents = source(prefix + file)
    // After library bundling, multiple icons can share the Button chunk. Mark
    // only the original data-only factory call so consumers can drop unused SVGs.
    if (part === 'icons' && (file.startsWith('icons/') || file === 'Icon.mjs')) {
      const call = file === 'Icon.mjs' ? 'forwardRef(' : 'createLucideIcon(__iconData)'
      assert(contents.includes(call), 'Review the new Lucide factory in ' + file)
      contents = contents.replace(call, '/* @__PURE__ */ ' + call)
      // Lucide also emits a bare property read on the local icon literal.
      // It is unused, but downstream bundlers conservatively keep the array.
      contents = contents.replace(/^__iconData\.node;\n/m, '')
    }
    outputs.set(file, contents)
    for (const [, specifier] of contents.matchAll(/^import\s+[^;]*?\sfrom\s*['"](\.[^'"]+)['"]/gm)) {
      copy(posix.join(posix.dirname(file), specifier + (part === 'classes' ? '.ts' : '')))
    }
  }
  const exports = []
  if (part === 'panels') {
    exports.push('Group', 'Panel', 'Separator')
    for (const ext of ['js', 'd.ts']) outputs.set('index.' + ext, source('dist/' + name + '.' + ext))
  } else if (part === 'classes') {
    exports.push('twMerge')
    copy('tw-merge.ts')
    // Keep the upstream config's internal data types out of public declarations.
    outputs.set('index.js', "export { twMerge } from './tw-merge.ts'\n")
    outputs.set('index.d.ts', "export { twMerge } from 'tailwind-merge'\n")
  } else if (part === 'icons') {
    bridge('context.mjs', 'useLucideContext')
    const modules = new Map()
    for (const [, members, path] of source(prefix + 'lucide-react.mjs').matchAll(/^export { ([^}]+) } from '\.\/(icons\/[^']+\.mjs)'/gm)) {
      for (const [, symbol] of members.matchAll(/default as (\w+)/g)) modules.set(symbol, path)
    }
    exports.push(...usedIcons())
    const index = exports.map(symbol => {
      const file = modules.get(symbol)
      assert(file, 'Unknown Lucide icon ' + symbol)
      copy(file)
      return 'export { default as ' + symbol + " } from './" + file + "'\n"
    })
    outputs.set('index.js', index.join(''))
    outputs.set('index.d.ts', 'export { ' + exports.join(', ') + " } from 'lucide-react'\n")
  } else {
    const entries = {
      AnimatePresence: 'components/AnimatePresence/index.mjs',
      MotionConfig: 'components/MotionConfig/index.mjs',
      useIsPresent: 'components/AnimatePresence/use-presence.mjs',
      useSpring: 'value/use-spring.mjs',
      useTransform: 'value/use-transform.mjs',
    }
    for (const symbol of ['LayoutGroupContext', 'MotionConfigContext', 'PresenceContext']) {
      bridge('context/' + symbol + '.mjs', symbol)
    }
    const index = ["export { motion } from 'framer-motion'\n"]
    exports.push('motion')
    for (const [symbol, path] of Object.entries(entries)) {
      copy(path)
      exports.push(symbol)
      index.push('export { ' + symbol + " } from './" + path + "'\n")
    }
    outputs.set('index.js', index.join(''))
    outputs.set('index.d.ts', 'export { ' + exports.join(', ') + " } from 'framer-motion'\n")
    assert.equal(pkg.dependencies['motion-dom'], json(root + '/package.json').dependencies['motion-dom'])
    assert.equal(json('node_modules/motion/package.json').dependencies[name], version, 'Update the motion/react reference too')
  }
  outputs.set('LICENSE.md', source(part === 'icons' ? 'LICENSE' : 'LICENSE.md'))
  const files = sorted(Object.fromEntries([...outputs].map(([file, content]) => [file, hash(content)])))
  const manifest = { name, version, resolved, integrity, license, exports, shared, inputs: sorted(inputs), files }
  outputs.set('manifest.json', JSON.stringify(manifest, null, 2) + '\n')
  const paths = existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }) : []
  assert(!paths.some(entry => entry.isSymbolicLink()), 'Unexpected symlink in ' + dir)
  const old = existsSync(dir + 'manifest.json') ? json(dir + 'manifest.json').files : {}
  const obsolete = []
  for (const entry of paths) {
    if (!entry.isFile()) continue
    const file = posix.join(entry.parentPath.replaceAll('\\', '/'), entry.name).slice(dir.length)
    const current = read(dir + file)
    if (current === outputs.get(file)) continue
    assert(action === 'update', 'Vendor drift at ' + dir + file)
    if (file !== 'manifest.json') assert.equal(hash(current), old[file], 'Local changes in ' + dir + file)
    if (!outputs.has(file)) obsolete.push(file)
  }
  for (const [file, text] of outputs) {
    if (action === 'check') assert(existsSync(dir + file), 'Missing ' + dir + file)
    else {
      mkdirSync(dirname(dir + file), { recursive: true })
      if (!existsSync(dir + file) || read(dir + file) !== text) writeFileSync(dir + file, text)
    }
  }
  for (const file of obsolete) unlinkSync(dir + file)
  console.log(part, name + '@' + version, exports.length, 'exports,', outputs.size, 'files')
}
