import { readFileSync } from 'node:fs'

// Standalone HTML reports travel with their screenshots, without a CSS server.
export const reportTypography = readFileSync(new URL('../src/typography.css', import.meta.url), 'utf8')
