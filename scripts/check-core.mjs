// A consumer outside the monorepo cannot accidentally resolve workspace peers.
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { runNpm } from './run-npm.mjs'

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const file = resolve('artifacts/core/ethengod-ui-core-' + pkg.version + '.tgz')
const cwd = mkdtempSync(join(tmpdir(),'ethen-owned-'))
try {
  writeFileSync(join(cwd,'package.json'), JSON.stringify({
    private:true, type:'module', dependencies:{
      '@ethengod/ui-core':'file:' + file, react:pkg.devDependencies.react, 'react-dom':pkg.devDependencies['react-dom'],
    },
  }))
  runNpm(['install','--ignore-scripts','--no-audit','--no-fund'],{cwd,encoding:'utf8'})
  writeFileSync(join(cwd,'check.mjs'), `import assert from 'node:assert/strict'
import {createElement as h} from 'react'
import {renderToStaticMarkup as render} from 'react-dom/server'
import * as ui from '@ethengod/ui-core'
import * as icons from '@ethengod/ui-core/icons'
import * as layout from '@ethengod/ui-core/layout'
import * as motion from '@ethengod/ui-core/motion'
import {readFileSync} from 'node:fs'
const pkg = JSON.parse(readFileSync('node_modules/@ethengod/ui-core/package.json','utf8'))
assert.deepEqual(pkg.dependencies ?? {},{})
assert.deepEqual(Object.keys(pkg.peerDependencies),['react'])
assert.deepEqual(Object.keys(ui).sort(),['Collapsible','Command','DirectionProvider','FieldGroup','Item','Sidebar','Table','Toggle','ToggleGroup','Typography','useDirection'])
assert.deepEqual(Object.keys(layout),['ResizableHandle','ResizablePanel','ResizablePanelGroup'])
const markup = render(h(ui.DirectionProvider,{dir:'rtl'},
 h(ui.Item,{title:'保存',media:h(icons.Heart),actions:h(ui.Toggle,{defaultPressed:true},'标记')}),
 h(ui.Command,{label:'菜单',onSelect(){}}, h(ui.Command.Item,{id:'export',label:'导出'})),
 h(motion.AnimatedNumber,{value:12}),h(layout.ResizablePanelGroup,null, h(layout.ResizablePanel),h(layout.ResizableHandle),h(layout.ResizablePanel))))
for (const token of ['dir="rtl"','aria-pressed="true"','eu-icon-heart','导出','>12<','role="separator"']) assert.ok(markup.includes(token),token)
for (const Icon of Object.values(icons)) assert.ok(render(h(Icon)).startsWith('<svg'))
const css = readFileSync(new URL(import.meta.resolve('@ethengod/ui-core/styles.css')),'utf8')
assert.ok(css.includes('.eu-toggle') && css.includes('.eu-animated-number') && !css.includes('@import'))
console.log('Clean install OK.', Object.keys(ui).length,'UI exports,',Object.keys(icons).length,'icons,',Object.keys(motion).length,'motion exports and',Object.keys(layout).length,'layout exports.')
`)
  execFileSync(process.execPath,['check.mjs'],{cwd,stdio:'inherit'})
} finally {
  rmSync(cwd,{recursive:true,force:true})
}
