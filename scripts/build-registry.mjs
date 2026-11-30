import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
const registry = JSON.parse(readFileSync('registry.json', 'utf8'))
mkdirSync('registry/items', { recursive: true })
for (const item of registry.items) {
  const output = { $schema: 'https://ui.shadcn.com/schema/registry-item.json', ...item, files: item.files.map(file => ({ ...file, content: readFileSync(file.path, 'utf8').replace(/\r\n/g, '\n') })) }
  writeFileSync(`registry/items/${item.name}.json`, JSON.stringify(output, null, 2) + '\n')
}
console.log(`Built ${registry.items.length} registry payloads`)
