#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { matchesTerms } from './catalog-search.mjs'

const catalog = JSON.parse(readFileSync(new URL('../catalog.json', import.meta.url), 'utf8'))
const args = process.argv.slice(2)
if (args.includes('--help') || args.includes('-h')) {
  console.log('Ethen UI catalog\n\n  ethen-ui find <keyword...> [--json]\n  ethen-ui catalog [keyword]\n\nMatches all space-separated terms in any order. With no keyword, lists every public export.')
  process.exit(0)
}
if (['find', 'catalog'].includes(args[0])) args.shift()
const json = args.includes('--json')
const query = args.filter(arg => arg !== '--json').join(' ').toLocaleLowerCase().trim()
const labels = new Map(catalog.libraries.map(library => [library.id, library.label]))
const matches = catalog.entries.filter(item => !query || matchesTerms(query, [
  item.name, item.library, item.category, item.status, item.import, item.useWhen, ...(item.keywords ?? []),
  labels.get(item.library), item.api, item.source.name, item.source.version, item.source.revision, item.source.license,
  item.sourcePath, item.docs, item.upstreamDocs, ...item.styles, item.examplePath, item.example, ...(item.constraints ?? []),
]))
if (json) console.log(JSON.stringify({ package: catalog.package, version: catalog.version, query, entries: matches }, null, 2))
else {
  for (const item of matches) console.log(`${item.name} [${item.category}, ${item.status}]\n  ${item.import}\n  ${item.useWhen}\n  ${item.docs}${item.examplePath ? ' → ' + item.examplePath : ''}\n`)
  console.log(`${matches.length} matches / ${catalog.entries.length} public exports`)
}
if (!matches.length) process.exitCode = 1
