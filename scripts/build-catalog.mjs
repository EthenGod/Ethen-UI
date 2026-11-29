import { writeFileSync } from 'node:fs'
import { catalog } from './catalog-data.mjs'
writeFileSync(new URL('../catalog.json', import.meta.url), JSON.stringify(catalog, null, 2) + '\n')
console.log(`Catalog generated: ${catalog.entries.length} public exports`)
