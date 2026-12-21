import { matchesTerms } from '../../scripts/catalog-search.mjs'
import type { ShowcaseItem } from './types.js'

export function matchesDemo(item: ShowcaseItem, query: string) {
  return matchesTerms(query, [item.name, item.title, item.description, ...item.tags])
}
