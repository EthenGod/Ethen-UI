import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, existsSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
const root = process.cwd()
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const catalog = JSON.parse(readFileSync('catalog.json', 'utf8'))
const work = mkdtempSync(join(tmpdir(), 'ethen-ui-consumer-'))
function run(command, args, cwd = work) {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', env: { ...process.env, npm_config_audit: 'false', npm_config_fund: 'false' } })
  if (result.status !== 0) { process.stderr.write(result.stdout ?? ''); process.stderr.write(result.stderr ?? ''); throw new Error(`${command} failed (${result.status})`) }
  return result.stdout
}
const packed = JSON.parse(run('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', work], root))[0]
const tar = join(work, packed.filename)
writeFileSync(join(work, 'package.json'), JSON.stringify({ name: 'ethen-ui-real-consumer', private: true, type: 'module', dependencies: { '@ethengod/ui': `file:${tar}`, react: pkg.devDependencies.react, 'react-dom': pkg.devDependencies['react-dom'] }, devDependencies: { vite: pkg.devDependencies.vite, typescript: pkg.devDependencies.typescript, '@types/react': pkg.devDependencies['@types/react'], '@types/react-dom': pkg.devDependencies['@types/react-dom'] } }, null, 2))
writeFileSync(join(work, 'index.html'), '<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/main.tsx"></script></body></html>')
writeFileSync(join(work, 'main.tsx'), `import { createRoot } from 'react-dom/client';
import { Theme, Button, Field, Panel, ToggleField } from '@ethengod/ui';
import '@ethengod/ui/styles.css';
createRoot(document.getElementById('root')!).render(<Theme mode="dark"><Panel title="消费项目"><Field label="名称" name="name" defaultValue="实际安装"/><ToggleField label="启用" defaultSelected/><Button>保存</Button></Panel></Theme>);
`)
const groups = Object.groupBy(catalog.entries, item => item.import)
const imports = Object.entries(groups).map(([path, entries]) => `import {${entries.map(item => item.name).join(',')}} from '${path}';`).join('\n')
writeFileSync(join(work, 'api-check.tsx'), imports + '\nexport const publicExports = {' + catalog.entries.map(item => item.name).join(',') + '};\n')
writeFileSync(join(work, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', jsx: 'react-jsx', strict: true, noEmit: true, skipLibCheck: true, lib: ['ES2022', 'DOM'] }, include: ['*.tsx'] }))
writeFileSync(join(work, 'vite.config.js'), `import { writeFileSync } from 'node:fs'; export default { plugins:[{name:'verify-module-boundaries',generateBundle(_options,bundle){const modules=[]; for(const chunk of Object.values(bundle)){if(chunk.type==='chunk')for(const [id,info] of Object.entries(chunk.modules)){if(info.renderedLength>0)modules.push(id)}};writeFileSync('included-modules.json',JSON.stringify(modules));}}]};`)
run('npm', ['install', '--ignore-scripts'])
const searchResult = run(join(work, 'node_modules/.bin/ethen-ui'), ['find', '设置'])
if (!searchResult.includes('SettingsPage')) throw new Error('Packaged catalog CLI did not find the settings recipe')
copyFileSync(join(work, 'node_modules/@ethengod/ui/registry/settings-starter.tsx'), join(work, 'settings-starter.tsx'))
run(join(work, 'node_modules/.bin/tsc'), ['--noEmit'])
run(join(work, 'node_modules/.bin/vite'), ['build'])
const installed = join(work, 'node_modules/@ethengod/ui')
for (const target of Object.values(pkg.exports)) {
  for (const file of typeof target === 'string' ? [target] : Object.values(target)) if (!existsSync(join(installed, file))) throw new Error(`Missing public entry: ${file}`)
}
for (const file of ['AI_INTEGRATION.md', 'COMPONENTS.md', 'RECIPES.md', 'THIRD-PARTY.md', 'catalog.json', 'dist/styles.css', 'dist/glass.css', 'src/motion/licenses/motion-primitives.txt', 'src/motion/licenses/magic-ui.txt', 'src/glass/RADIX-COLORS-LICENSE.txt']) if (!existsSync(join(installed, file))) throw new Error(`Missing packaged file: ${file}`)
const styles = readFileSync(join(installed, 'dist/styles.css'), 'utf8')
if (/@import\s+["'](?:tailwindcss|@heroui)/.test(styles)) throw new Error('CSS still requires consumer-side Tailwind compilation')
const modules = JSON.parse(readFileSync(join(work, 'included-modules.json'), 'utf8'))
if (!modules.length) throw new Error('Bundler did not expose rendered modules; cannot verify optional runtime boundary')
const unwanted = modules.filter(id => /\/motion(?:-dom|-utils)?\/|\/framer-motion\/|glass-runtime|react-resizable-panels/.test(id))
if (unwanted.length) throw new Error(`Optional code in basic consumer: ${unwanted.join(', ')}`)
writeFileSync(join(work, 'api.config.js'), `export default {build:{outDir:'dist-api',lib:{entry:'api-check.tsx',formats:['es'],fileName:'api'},minify:false}};`)
run(join(work, 'node_modules/.bin/vite'), ['build', '--config', 'api.config.js'])
mkdirSync(resolve('artifacts'), { recursive: true })
writeFileSync('artifacts/consumer-check.json', JSON.stringify({ passed: true, workspace: work, package: packed.filename, packedSize: packed.size, unpackedSize: packed.unpackedSize, checks: ['real npm tar installation','all public files present','all public TypeScript exports','all public runtime exports bundled','registry settings starter typechecked against installed package','installed catalog CLI search','production Vite build without a Tailwind plugin','packaged AI documentation and source notices','no motion, glass or resizable runtime in basic consumer'], exports: catalog.entries.length, modules: modules.length }, null, 2))
console.log(`Consumer verified: ${packed.filename}; ${modules.length} rendered modules; optional runtimes absent.`)
