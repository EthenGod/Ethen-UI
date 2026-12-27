import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

it('ships styles for the HeroUI controls and compound slots used by the library and gallery', () => {
  const used = new Set(['close-button', 'surface', 'list-box-item', 'list-box-section'])
  for (const root of ['src', 'preview']) {
    for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
      if (!/\.tsx?$/.test(file)) continue
      const source = readFileSync(join(root, file), 'utf8')
      for (const [, name] of source.matchAll(/['"]@heroui\/react\/([\w-]+)['"]/g)) used.add(name)
    }
  }
  used.delete('form') // Form is unstyled in HeroUI 3.
  const css = readFileSync('src/components/heroui.css', 'utf8')
  const shipped = [...css.matchAll(/@heroui\/styles\/components\/([\w-]+)\.css/g)].map(match => match[1])
  expect(shipped.sort()).toEqual([...used].sort())
  for (const file of ['src/styles.css', 'src/control-styles.css', 'preview/controls.css']) {
    expect(readFileSync(file, 'utf8')).not.toMatch(/@import\s+['"]@heroui\/styles['"]/)
  }
})
