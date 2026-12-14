import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { previewBuildRecord } from './preview-build-record.mjs'

// check:examples extracted these exact programs from the published source panes
// and README. Only this optional review build imports them all into one entry.
const report = JSON.parse(readFileSync('artifacts/examples-check.json', 'utf8'))
assert(report.passed && report.examples.length > 0, 'Run npm run verify before building the review page.')
const programs = resolve('artifacts/design-programs')
mkdirSync(programs, { recursive: true })
const manual = [...readFileSync('COMPONENTS.md', 'utf8').matchAll(/^`{3}tsx\s*\r?\n([\s\S]*?)^`{3}/gm)].map(match => match[1])
assert.equal(manual.length, 4, 'Map every new manual excerpt to a runnable review case.')
const fragments = [
  ['manual-default', "import { Field, ToggleField, SelectField } from '@ethengod/ui'", "const [enabled,setEnabled]=useState(true), [group,setGroup]=useState<string|null>('work')"],
  ['manual-glass', "import { GlassField, GlassSelect, GlassDialog, GlassButton, GlassSurface } from '@ethengod/ui/glass'\nimport { AnimatedNumber } from '@ethengod/ui/motion'", "const [language,setLanguage]=useState('zh'), [total,setTotal]=useState(23)"],
  ['manual-layout', "import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@ethengod/ui/layout'", ''],
]
for (const [i, [name, imports, state]] of fragments.entries()) {
  const body = "import { useState } from 'react'\n" + imports + "\nexport function Example(){const [name,setName]=useState('潮汐'),nameError=name.trim()?'':'请填写名称';\n" +
    state + '\nreturn <>\n' + manual[i] + (name === 'manual-glass' ? manual[3] : '') + '\n</>}\n'
  writeFileSync(resolve(programs, name + '.tsx'), body)
}
const guide = readFileSync('preview/main.tsx', 'utf8').split('function UsageGuide(')[1].split('return <ShellDialog')[0]
const strings = [...guide.matchAll(/^\s*[?:]\s*("(?:\\.|[^"\\])*")/gm)]
assert.equal(strings.length, 2, 'Update the review harness when the guide source changes.')
strings.forEach((match, index) => writeFileSync(resolve(programs, 'guide-' + (index ? 'default' : 'glass') + '.tsx'), JSON.parse(match[1]) + '\n'))
await build({ configFile: false, root: resolve('tests/design'), base: './', plugins: [react(), previewBuildRecord()],
  build: { outDir: resolve('out/review'), emptyOutDir: false } })
