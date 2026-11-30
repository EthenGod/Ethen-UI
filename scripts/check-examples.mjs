import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { sampleSource } from './sample-source.mjs'
import { API, DiagnosticCategory } from 'typescript/unstable/sync'
import * as ast from 'typescript/unstable/ast'

// TypeScript 7's bundled AST API replaces the old JavaScript compiler API.
// Parse the gallery data without importing React or running its components.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const artifactRoot = resolve(root, 'artifacts')
const work = resolve(artifactRoot, 'examples-check')
const reportPath = resolve(artifactRoot, 'examples-check.json')
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
const displayPath = path => relative(root, path).split(sep).join('/')
const digest = text => createHash('sha256').update(text).digest('hex')
const report = {
  startedAt: new Date().toISOString(),
  passed: false,
  package: `${pkg.name}@${pkg.version}`,
  target: 'Compiled dist declarations through package exports; no source aliases or ambient CSS fallback',
  examples: [],
  diagnostics: [],
}

function literal(node, context) {
  assert(node && (ast.isStringLiteral(node) || ast.isNoSubstitutionTemplateLiteral(node)),
    `${context}: expected a static string; update the extractor explicitly if the gallery format changes.`)
  return node.text
}

function property(object, name) {
  const matches = object.properties.filter(item => ast.isPropertyAssignment(item)
    && (ast.isIdentifier(item.name) || ast.isStringLiteral(item.name)) && item.name.text === name)
  assert.equal(matches.length, 1, `Expected exactly one ${name} property in a gallery item.`)
  return matches[0].initializer
}

function extractGallery(program, fileName, arrayName, library) {
  const file = program.getSourceFile(resolve(root, fileName))
  assert(file, `Cannot parse ${fileName}.`)
  assert.equal(program.getSyntacticDiagnostics(file.fileName).length, 0, `${fileName} has syntax errors.`)
  const declarations = file.statements.filter(ast.isVariableStatement)
    .flatMap(statement => [...statement.declarationList.declarations])
    .filter(item => ast.isIdentifier(item.name) && item.name.text === arrayName)
  assert.equal(declarations.length, 1, `Expected one ${arrayName} declaration in ${fileName}.`)
  const array = declarations[0].initializer
  assert(array && ast.isArrayLiteralExpression(array) && array.elements.length,
    `${arrayName} must remain an explicit non-empty array.`)
  const helpers = file.statements.filter(item => ast.isFunctionDeclaration(item) && item.name?.text === 'codeFor')
  let helperSource
  if (helpers.length) {
    assert.equal(helpers.length, 1, `Expected one codeFor helper in ${fileName}.`)
    const helper = helpers[0]
    assert(helper.body, 'codeFor must have a function body.')
    const parameters = helper.parameters.map(parameter => {
      assert(ast.isIdentifier(parameter.name) && !parameter.dotDotDotToken,
        'codeFor parameters must be simple identifiers.')
      const initial = parameter.initializer ? ` = ${JSON.stringify(literal(parameter.initializer, 'codeFor default'))}` : ''
      return parameter.name.text + initial
    })
    // Preserve the actual helper body; omit only its parameter type annotations.
    helperSource = `function codeFor(${parameters.join(', ')}) ${helper.body.getText(file)}`
  }
  return array.elements.map(item => {
    assert(ast.isObjectLiteralExpression(item), `${arrayName} contains a non-literal item.`)
    const id = literal(property(item, 'id'), `${arrayName} id`)
    assert(/^[a-z0-9-]+$/.test(id), `Unsupported example id: ${id}`)
    const codeNode = property(item, 'code')
    let code
    if (ast.isCallExpression(codeNode)) {
      assert(ast.isIdentifier(codeNode.expression) && codeNode.expression.text === 'codeFor' && helperSource,
        `${fileName}:${id}: only the local codeFor helper is supported.`)
      const args = codeNode.arguments.map(argument => literal(argument, `${id} codeFor argument`))
      code = runInNewContext(`${helperSource}\ncodeFor(...args)`, { args }, {
        timeout: 1000, contextCodeGeneration: { strings: false, wasm: false }, filename: fileName,
      })
    } else code = literal(codeNode, `${fileName}:${id} code`)
    assert.equal(typeof code, 'string', `${id}: codeFor must return a string.`)
    return { id, library, source: fileName, sourceLine: file.getLineAndCharacterOfPosition(codeNode.getStart(file)).line + 1, code }
  })
}

function extractReadme() {
  const lines = readFileSync(resolve(root, 'README.md'), 'utf8').split(/\r?\n/)
  const examples = []
  for (let index = 0; index < lines.length; index++) {
    if (!/^```tsx\s*$/.test(lines[index])) continue
    const sourceLine = index + 2
    const content = []
    while (++index < lines.length && !/^```\s*$/.test(lines[index])) content.push(lines[index])
    assert(index < lines.length, 'README.md contains an unclosed TSX fence.')
    examples.push({ id: `readme-${examples.length + 1}`, library: 'readme', source: 'README.md', sourceLine, code: content.join('\n') })
  }
  assert(examples.length, 'README.md must include at least one TSX example.')
  return examples
}

let api
let sourceSnapshot
let examplesSnapshot
try {
  for (const [entry, target] of Object.entries(pkg.exports)) {
    if (typeof target !== 'object') continue
    assert(typeof target.types === 'string' && target.types.startsWith('./dist/'),
      `${entry} must expose compiled types in dist/.`)
    assert(existsSync(resolve(root, target.types)), `Missing ${target.types}; run npm run build:lib first.`)
  }
  api = new API({ cwd: root })
  const sourceConfig = resolve(root, 'tsconfig.json')
  sourceSnapshot = api.updateSnapshot({ openProjects: [sourceConfig] })
  const sourceProject = sourceSnapshot.getProject(sourceConfig)
  assert(sourceProject, 'Cannot load the gallery source project for extraction.')
  const examples = [
    ...extractGallery(sourceProject.program, 'preview/gallery/foundation.tsx', 'foundationDemos', 'default'),
    ...extractGallery(sourceProject.program, 'preview/gallery/glass-collection.tsx', 'glassDemos', 'glass'),
    ...['default', 'glass'].map(library => {
      const source = `preview/samples/${library}-form.tsx`
      const code = sampleSource(readFileSync(resolve(root, source), 'utf8'), readFileSync(resolve(root, 'preview/samples/model.ts'), 'utf8'), library)
      return { id: 'cover-sample', library, source, sourceLine: 1, code }
    }),
    ...extractReadme(),
  ]
  const keys = examples.map(item => `${item.library}-${item.id}`)
  assert.equal(new Set(keys).size, keys.length, 'Example ids must be unique within each collection.')
  mkdirSync(work, { recursive: true })
  const files = examples.map((example, index) => {
    assert(example.code.trim(), `${example.id} is empty.`)
    assert(!/@ts-(?:ignore|nocheck|expect-error)\b/.test(example.code), `${example.id} suppresses TypeScript diagnostics.`)
    const path = resolve(work, `${keys[index]}.tsx`)
    writeFileSync(path, example.code + '\n')
    report.examples.push({ ...example, code: undefined, generatedFile: displayPath(path), sha256: digest(example.code) })
    return path
  })
  // No inherited config, paths, source redirects, vite/client or generated CSS declarations.
  // Package self-resolution must use the same exports/types entries as a consumer.
  const compilerOptions = {
    target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', jsx: 'react-jsx',
    lib: ['ES2022', 'DOM', 'DOM.Iterable'], types: ['react', 'react-dom'],
    strict: true, noEmit: true, skipLibCheck: true, noUncheckedSideEffectImports: true,
    disableSourceOfProjectReferenceRedirect: true,
  }
  const configPath = resolve(work, 'tsconfig.json')
  writeFileSync(configPath, JSON.stringify({ compilerOptions, files }, null, 2) + '\n')
  report.compilerOptions = compilerOptions
  examplesSnapshot = api.updateSnapshot({ closeProjects: [sourceConfig], openProjects: [configPath], fileChanges: { invalidateAll: true } })
  const project = examplesSnapshot.getProject(configPath)
  assert(project, 'Cannot load the isolated examples project.')
  const program = project.program
  const diagnostics = [
    ...program.getConfigFileParsingDiagnostics(), ...program.getProgramDiagnostics(),
    ...program.getGlobalDiagnostics(), ...program.getSyntacticDiagnostics(),
    ...program.getBindDiagnostics(), ...program.getSemanticDiagnostics(),
  ]
  const unique = new Map(diagnostics.map(item => [`${item.fileName}:${item.pos}:${item.code}:${item.text}`, item]))
  report.diagnostics = [...unique.values()].map(item => {
    const source = item.fileName ? program.getSourceFile(item.fileName) : undefined
    const position = source && item.pos >= 0 ? source.getLineAndCharacterOfPosition(item.pos) : undefined
    return {
      file: item.fileName ? displayPath(item.fileName) : undefined,
      line: position ? position.line + 1 : undefined, column: position ? position.character + 1 : undefined,
      code: item.code, category: DiagnosticCategory[item.category], message: item.text,
      details: item.messageChain?.map(child => child.text),
    }
  })
  const loaded = new Set(program.getSourceFileNames().map(file => resolve(file)))
  const forbidden = [...loaded].filter(file => file.startsWith(resolve(root, 'src') + sep)
    || file.startsWith(resolve(root, 'preview') + sep))
  assert.equal(forbidden.length, 0, `Examples resolved library source instead of dist: ${forbidden.map(displayPath).join(', ')}`)
  const importedEntries = new Set()
  for (const file of files) {
    const source = program.getSourceFile(file)
    assert(source, `Missing generated example ${displayPath(file)}.`)
    for (const statement of source.statements.filter(ast.isImportDeclaration)) {
      const specifier = literal(statement.moduleSpecifier, 'example import')
      if (specifier !== pkg.name && !specifier.startsWith(pkg.name + '/')) continue
      importedEntries.add(specifier)
      const target = pkg.exports['.' + specifier.slice(pkg.name.length)]
      assert(target && typeof target === 'object' && typeof target.types === 'string', `Unknown typed public entry: ${specifier}`)
      assert(loaded.has(resolve(root, target.types)), `${specifier} did not resolve to ${target.types}.`)
    }
  }
  for (const file of loaded) {
    if (!file.endsWith('.d.ts')) continue
    for (const match of readFileSync(file, 'utf8').matchAll(/declare\s+module\s+(['"])(.*?)\1/g)) {
      assert(!(match[2].includes('*') && (match[2].includes('css') || match[2] === '*')),
        `Ambient stylesheet fallback is not allowed: ${displayPath(file)} declares ${match[2]}.`)
    }
  }
  report.counts = { default: examples.filter(item => item.library === 'default').length,
    glass: examples.filter(item => item.library === 'glass').length,
    readme: examples.filter(item => item.library === 'readme').length, total: examples.length }
  report.importedEntries = [...importedEntries].sort()
  report.resolvedLibraryDeclarations = [...loaded].filter(file => file.startsWith(resolve(root, 'dist') + sep)).map(displayPath).sort()
  report.passed = report.diagnostics.every(item => item.category !== 'Error')
  if (!report.passed) {
    for (const item of report.diagnostics) console.error(`${item.file ?? 'tsconfig'}${item.line ? `:${item.line}:${item.column}` : ''} TS${item.code}: ${item.message}`)
    process.exitCode = 1
  } else console.log(`Verified ${examples.length} real examples (${report.counts.default} default, ${report.counts.glass} glass, ${report.counts.readme} README) against dist; no source aliases or CSS fallback.`)
} catch (error) {
  report.error = error instanceof Error ? error.message : String(error)
  console.error(`Example verification failed: ${report.error}`)
  process.exitCode = 1
} finally {
  examplesSnapshot?.dispose()
  sourceSnapshot?.dispose()
  api?.close()
  report.finishedAt = new Date().toISOString()
  mkdirSync(artifactRoot, { recursive: true })
  writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n')
}
