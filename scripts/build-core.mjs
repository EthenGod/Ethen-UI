// Assemble only the UI owned by this package. Type-check from a closed file list,
// then verify the generated module graph without aliasing any legacy dependencies.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runNpm } from './run-npm.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const read = path => readFileSync(join(root,path),'utf8')
const pkg = JSON.parse(read('package.json'))
const target = resolve(root,'artifacts/core')
mkdirSync(target,{recursive:true})
const work = mkdtempSync(join(target,'project-'))
mkdirSync(join(work,'src/core'),{recursive:true})
const write = (name, data) => writeFileSync(join(work,name), typeof data === 'string' ? data : JSON.stringify(data,null,2) + '\n')
for (const file of ['LICENSE','src/primitives','src/layout','src/components/field-group.tsx','docs/licenses/shadcn-MIT.txt','src/lib/react-tools.ts','src/motion','src/icons','src/lib/cn.ts','src/lib/media.ts','src/lib/theme-motion.ts']) {
  cpSync(join(root,file),join(work,file),{recursive:true})
}
const entry = name => ({types:'./dist/' + name + '/index.d.ts', import:'./dist/' + name + '/index.js'})
write('src/core/index.ts', "'use client'\nexport * from '../primitives/index.js'\nexport { FieldGroup, type FieldGroupProps } from '../components/field-group.js'\n")
write('package.json', {
  name:'@ethengod/ui-core', version:pkg.version, private:true, type:'module', license:pkg.license,
  exports:{ '.':entry('core'), './layout':entry('layout'), './icons':entry('icons'), './motion':entry('motion'), './styles.css':'./styles.css' },
  types:'./dist/core/index.d.ts', sideEffects:['**/*.css'], peerDependencies:{react:pkg.peerDependencies.react},
})
write('README.md',read('docs/CORE.md'))
write('styles.css',['src/primitives/core.css','src/primitives/primitives.css','src/layout/layout.css','src/motion/motion.css'].map(read).join('\n'))
write('tsconfig.json', {
  compilerOptions:{
    strict:true, skipLibCheck:false, module:'NodeNext', moduleResolution:'NodeNext',
    target:'ES2022', jsx:'react-jsx', declaration:true, rootDir:'src', outDir:'dist', types:['react'],
  },
  include:['src'],
})
execFileSync(process.execPath,[join(root,'node_modules/typescript/bin/tsc'),'-p',work],{stdio:'inherit'})
for (const file of readdirSync(join(work,'dist'), {recursive:true})) {
  if (!/\.(?:js|d\.ts)$/.test(file)) continue
  const code = readFileSync(join(work,'dist',file),{encoding:'utf8',flag:'r'})
  for (const [,id] of code.matchAll(/(?:\bfrom\s+|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"]([^'"]+)['"]/g)) {
    if (!id.startsWith('.') && !['react','react/jsx-runtime'].includes(id)) {
      throw new Error('Unexpected dependency in ' + file + ' → ' + id)
    }
  }
}
const [pack] = JSON.parse(runNpm(['pack','--json','--ignore-scripts','--pack-destination',target],{cwd:work,encoding:'utf8'}))
console.log('React-only package', join(target,pack.filename), pack.size + ' bytes')

rmSync(work,{recursive:true,force:true})
