import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { runNpm } from './run-npm.mjs'

const root = process.cwd()
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const catalog = JSON.parse(readFileSync('catalog.json', 'utf8'))
const browserCheck = process.argv.includes('--browser')
const temporaryRoot = realpathSync(tmpdir())
const prefix = 'ethen-ui-consumer-'
const work = mkdtempSync(join(temporaryRoot, prefix))
let stage = 'pack library tarball'

function options(cwd = work) {
  return { cwd, encoding: 'utf8', env: { ...process.env, npm_config_audit: 'false', npm_config_fund: 'false' } }
}
function runBin(packageName, binary, args) {
  stage = [binary, ...args].join(' ')
  const packageDir = join(work, 'node_modules', packageName)
  const { bin } = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'))
  const script = typeof bin === 'string' ? bin : bin?.[binary]
  if (!script) throw new Error(`Missing ${binary} in package ${packageName}`)
  return execFileSync(process.execPath, [join(packageDir, script), ...args], options())
}

// Each completed consumer writes one self-contained report. A parallel run may
// finish at the same time, so publish the JSON in a single rename.
function publishReport(name, result) {
  const dir = join(root, 'artifacts')
  mkdirSync(dir, { recursive: true })
  const pending = join(dir, name + '.' + process.pid + '.' + basename(work) + '.tmp')
  try {
    writeFileSync(pending, JSON.stringify({ ...result, finishedAt: new Date().toISOString() }, null, 2) + '\n', { flag: 'wx' })
    renameSync(pending, join(dir, name))
  } finally {
    rmSync(pending, { force: true })
  }
}

function moduleName(id) {
  const path = id.replaceAll('\\', '/')
  const dependency = path.indexOf('/node_modules/')
  if (dependency >= 0) return path.slice(dependency + 1)
  return path.startsWith('\0') ? 'virtual:' + basename(path) : basename(path)
}

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}

function verifyConsumer() {
  const packed = JSON.parse(runNpm(['pack', '--ignore-scripts', '--json', '--pack-destination', work], options(root)))[0]
  // Test the bytes a user actually downloads, through the same relative vendor path.
  const download = join(root, 'out/downloads', packed.filename)
  const tar = join(work, 'vendor', packed.filename)
  stage = 'match gallery download against current source'
  if (!existsSync(download)) throw new Error('Missing gallery download. Run npm run build first.')
  if (sha256(readFileSync(download)) !== sha256(readFileSync(join(work, packed.filename)))) {
    throw new Error('Gallery download differs from the current package. Rebuild the gallery before verification.')
  }
  mkdirSync(dirname(tar))
  copyFileSync(download, tar)
  writeFileSync(join(work, 'package.json'), JSON.stringify({ name: 'ethen-ui-real-consumer', private: true, type: 'module', dependencies: { react: pkg.devDependencies.react, 'react-dom': pkg.devDependencies['react-dom'] }, devDependencies: { vite: pkg.devDependencies.vite, typescript: pkg.devDependencies.typescript, '@types/react': pkg.devDependencies['@types/react'], '@types/react-dom': pkg.devDependencies['@types/react-dom'] } }, null, 2))
  writeFileSync(join(work, 'index.html'), '<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/main.tsx"></script></body></html>')
  writeFileSync(join(work, 'main.tsx'), `import { createRoot } from 'react-dom/client';
import { Theme, Button, Field, Panel, ToggleField } from '@ethengod/ui';
import '@ethengod/ui/styles.css';
createRoot(document.getElementById('root')!).render(<Theme mode="dark"><Panel title="消费项目"><Field label="名称" name="name" defaultValue="实际安装"/><ToggleField label="启用" defaultSelected/><Button>保存</Button></Panel></Theme>);
`)
  writeFileSync(join(work, 'glass.html'), '<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><script type="module" src="/glass-main.tsx"></script></body></html>')
  writeFileSync(join(work, 'glass-main.tsx'), `import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GlassTheme, GlassButton, GlassField, GlassSelect, GlassSwitch, GlassSlider, GlassSegmented, GlassSurface, GlassDialog, GlassTooltip, GlassFocusSearch, GlassSpotlightSearch } from '@ethengod/ui/glass';
import '@ethengod/ui/glass.css';
function App() {
  const [value, setValue] = useState(64);
  const [selected, setSelected] = useState('first');
  const [enabled, setEnabled] = useState(true);
  return <GlassTheme mode="light"><GlassSurface>
    <GlassField label="名称" defaultValue="独立玻璃消费" />
    <GlassFocusSearch value="" matches={[]} onValueChange={() => {}} />
    <GlassSpotlightSearch items={[{id:'one',title:'第一项'}]} onSelect={() => {}} />
    <GlassSelect label="画质" defaultValue="high"><option value="high">高清</option><option value="original">原始</option></GlassSelect>
    <GlassSwitch label="启用" checked={enabled} onCheckedChange={setEnabled} />
    <GlassSlider label="音量" hideLabel value={value} onValueChange={setValue} />
    <GlassSegmented label="范围" value={selected} onChange={setSelected} options={[{value:'first',label:'第一项'},{value:'second',label:'第二项'}]} />
    <GlassTooltip label="保存内容"><GlassButton>保存</GlassButton></GlassTooltip>
    <GlassDialog trigger="打开偏好" title="偏好" variant="sheet"><p>独立玻璃弹层</p></GlassDialog>
    <GlassDialog open={false} onOpenChange={() => {}} title="受控详情" className="consumer-dialog" hideFooter closeButtonLabel="关闭详情"><p>外部触发的玻璃面板</p></GlassDialog>
  </GlassSurface></GlassTheme>
}
createRoot(document.getElementById('root')!).render(<App />);
`)
  writeFileSync(join(work, 'search.html'), '<html><body><div id="root"></div><script type="module" src="/search-consumer.tsx"></script></body></html>')
  writeFileSync(join(work, 'search-consumer.tsx'), `import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Theme, FocusSearch, SpotlightSearch } from '@ethengod/ui';
import '@ethengod/ui/styles.css';
const items = [{id:'one',title:'第一项',route:'/one'}];
function SearchPage() {
  const [query, setQuery] = useState('');
  return <Theme><FocusSearch value={query} matches={items.filter(item => item.title.includes(query))} onValueChange={setQuery} />
    <SpotlightSearch items={items} onSelect={item => setQuery(item.route)} /></Theme>;
}
createRoot(document.getElementById('root')!).render(<SearchPage />);
`)
  // Compile both public entry points against the installed declarations, including
  // generic inference and the controlled event signatures used in applications.
  for (const skin of ['', 'Glass']) {
    const source = skin ? '@ethengod/ui/glass' : '@ethengod/ui'
    writeFileSync(join(work, skin ? 'toast-glass.tsx' : 'toast-default.tsx'), `import { createRoot } from 'react-dom/client';
import { ${skin}Theme as Theme, ${skin}Button as Button, ${skin}ToastProvider as ToastProvider, use${skin}Toast as useToast } from '${source}';
function Save() {
  const api = useToast();
  return <Button onPress={() => api.add({ title: '已保存' })}>保存</Button>;
}
createRoot(document.getElementById('root')!).render(<Theme><ToastProvider><Save /></ToastProvider></Theme>);
`)
    const names = ['ActionMenu', 'ContextMenu', 'DataTable', 'Calendar', 'DatePicker', 'Button', 'ToastProvider', 'ScrollArea', 'TextArea']
    const bindings = names.map(name => skin ? skin + name + ' as ' + name : name)
    bindings.push(skin ? 'useGlassToastHistory as useToastHistory' : 'useToastHistory')
    bindings.push(skin ? 'useGlassToast as useToast' : 'useToast', skin ? 'GlassDialog as Prompt' : 'DialogPanel as Prompt')
    writeFileSync(join(work, skin + 'Collections.tsx'), `import {${bindings.join(',')}} from '${source}';
import type { ${skin}ToastApi, ${skin}ToastOptions, ${skin}ToastRecord, ${skin}ScrollAreaProps } from '${source}';
import { useState } from 'react';
export function clearUndo(api: ${skin}ToastApi, id: string) {
  api.update(id, { action: undefined, description: undefined });
}
function Task() {
  const [open, setOpen] = useState(false);
  const api: ${skin}ToastApi = useToast();
  const records: readonly ${skin}ToastRecord[] = useToastHistory();
  void records;
  const pending: ${skin}ToastOptions = { title: '正在同步', tone: 'loading' };
  const props: ${skin}ScrollAreaProps = { label: '记录', style: { maxHeight: 148 }, children: <div style={{ width: 580, height: 410 }}>条目</div> };
  return <>
    <div dir="rtl"><ScrollArea {...props} /></div>
    <Button onPress={() => {
      const id = api.add(pending);
      api.update(id, { tone: 'success', title: '已同步', description: '已下载 3 张照片', action: { label: '确认', onPress: () => api.close() } });
      const count: Promise<number> = api.promise(Promise.resolve(3), {
        loading: '保存中', success: n => '已保存 ' + n.toFixed() + ' 项', error: reason => String(reason),
      });
      void count;
    }}>同步</Button>
    <Button onPress={() => setOpen(true)}>打开操作</Button>
    <Prompt open={open} onOpenChange={setOpen} title="操作详情">
      <Button onPress={() => api.add({ title: '同步失败', priority: 'high', tone: 'danger' })}>重试同步</Button>
    </Prompt>
  </>;
}
export const notification = <ToastProvider limit={2} historyLimit={5} historyDuration={300_000} timeout={0}><Task /></ToastProvider>;
const commands = { label: '文件', items: [{ id: 'save', label: '保存' }], onAction: (key: string) => key };
const date = { label: '日期', value: '2024-02-29', onChange: (day: string | null) => day };
export const suite = <>
  <TextArea ${skin ? 'label="说明"' : 'aria-label="说明"'} characterLimit={80} resize="both" counterMode="warning" />
  <ActionMenu {...commands} trigger={<Button>操作</Button>} />
  <ContextMenu {...commands}>文件</ContextMenu>
  <DataTable label="文件" rows={[{id: 'one', n: 2}]} getRowKey={row => row.id}
    getRowLabel={row => row.id} columns={[{ id: 'n', label: '数量', render: row => row.n, compare: (a, b) => a.n - b.n }]} />
  <Calendar {...date} /><DatePicker {...date} name="opening" />
</>;
`)
    if (browserCheck) {
      const entry = skin ? 'glass' : 'default'
      const caption = skin
        ? '<GlassTextArea label="摘要" description="简短说明" error="请输入摘要" characterLimit={80} />'
        : '<TextField isInvalid><Label>摘要</Label><Description>简短说明</Description><TextArea characterLimit={80} /><FieldError>请输入摘要</FieldError></TextField>'
      writeFileSync(join(work, entry + '-check.tsx'), `import { createRoot } from 'react-dom/client'
import { ${skin}Theme as Root, ${skin ? 'GlassTextArea' : 'TextField, Label, Description, TextArea, FieldError'} } from '${source}'
import '@ethengod/ui/${skin ? 'glass' : 'styles'}.css'
import { notification } from './${skin}Collections'
${skin ? "import { editor } from './glass-controls'" : ''}
createRoot(document.getElementById('root')!).render(<Root>{notification}${skin ? '{editor}' : ''}${caption}</Root>)
`)
      writeFileSync(join(work, entry + '-check.html'), `<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><body style="margin:0">
<div id="root"></div><script type="module" src="/${entry}-check.tsx"></script></body></html>`)
    }
  }
  writeFileSync(join(work, 'glass-controls.tsx'), `import {
  GlassButton, GlassCheckbox, GlassPopover, GlassTabs, GlassTextArea, type GlassTabsProps,
} from '@ethengod/ui/glass';
const items: GlassTabsProps<'photo' | 'video'>['items'] = [
  { value: 'photo', label: '照片', content: <GlassTextArea label="说明" name="caption" characterLimit={80} onChange={e => e.currentTarget.value.trim()} /> },
  { value: 'video', label: '视频', content: <GlassCheckbox label="全选" checked="mixed" onCheckedChange={v => !v} /> },
];
export const editor = <GlassPopover label="编辑" trigger={<GlassButton>编辑</GlassButton>}>
  {({ close }) => <>
    <GlassTabs label="资料" keepMounted items={items} onValueChange={value => { const id: 'photo' | 'video' = value }} />
    <GlassButton onPress={close}>完成</GlassButton>
  </>}
</GlassPopover>;
`)
  writeFileSync(join(work, 'popover-glass.tsx'), `import { createRoot } from 'react-dom/client';
import { GlassTheme, GlassButton, GlassPopover } from '@ethengod/ui/glass';
createRoot(document.getElementById('root')!).render(<GlassTheme>
  <GlassPopover trigger={<GlassButton>编辑</GlassButton>} label="编辑">照片说明</GlassPopover>
</GlassTheme>);
`)
  const groups = Object.groupBy(catalog.entries, item => item.import)
  const imports = Object.entries(groups).map(([path, entries]) => `import {${entries.map(item => item.name).join(',')}} from '${path}';`).join('\n')
  writeFileSync(join(work, 'api-check.tsx'), imports + '\nexport const publicExports = {' + catalog.entries.map(item => item.name).join(',') + '};\n')
  writeFileSync(join(work, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', jsx: 'react-jsx', strict: true, exactOptionalPropertyTypes: true, noEmit: true, skipLibCheck: true, lib: ['ES2022', 'DOM'] }, include: ['*.tsx'] }))
  writeFileSync(join(work, 'vite.config.js'), `import { writeFileSync } from 'node:fs'; export default { plugins:[{name:'verify-module-boundaries',generateBundle(_options,bundle){const modules=[]; for(const chunk of Object.values(bundle)){if(chunk.type==='chunk')for(const [id,info] of Object.entries(chunk.modules)){if(info.renderedLength>0)modules.push(id)}};writeFileSync('included-modules.json',JSON.stringify(modules));}}]};`)
  stage = 'install library tarball'
  runNpm(['install', '--ignore-scripts', './vendor/' + packed.filename], options())
  const fontInput = process.env.ETHEN_MISANS_FILE
  const bundledFonts = ['open-sans-latin.woff2', 'noto-sans-mono-latin.woff2', 'NotoSansCJKsc-Regular.otf']
  const allowedFonts = new Set(bundledFonts.map(name => 'src/fonts/' + name))
  if (packed.files.some(({ path }) => path.startsWith('ethen-fonts/') ||
    (/\.(?:[ot]tf|woff2?|ttc)$/i.test(path) && !allowedFonts.has(path)))) {
    throw new Error('Do not redistribute privately acquired fonts in the package')
  }
  if (fontInput) {
    stage = 'prepare application fonts from the official variable font'
    execFileSync(process.execPath, ['node_modules/@ethengod/ui/scripts/prepare-fonts.mjs', resolve(fontInput)], options())
    for (const entry of ['main.tsx', 'glass-main.tsx']) {
      writeFileSync(join(work, entry), "\nimport './ethen-fonts/fonts.css';\n", { flag: 'a' })
    }
  }
  const searchResult = runBin('@ethengod/ui', 'ethen-ui', ['find', '设置'])
  if (!searchResult.includes('SettingsPage')) throw new Error('Packaged catalog CLI did not find the settings recipe')
  for (const terms of [['表格', '排序'], ['批量选择']]) {
    const result = JSON.parse(runBin('@ethengod/ui', 'ethen-ui', ['find', ...terms, '--json']))
    if (result.entries.map(item => item.name).join(',') !== 'DataTable,GlassDataTable') {
      throw new Error(`Unexpected packaged catalog results for ${terms.join(' ')}`)
    }
  }
  const registry = JSON.parse(readFileSync(join(work, 'node_modules/@ethengod/ui/registry.json'), 'utf8'))
  for (const item of registry.items) {
    for (const file of item.files.filter(file => file.type === 'registry:component')) {
      copyFileSync(join(work, 'node_modules/@ethengod/ui', file.path), join(work, basename(file.path)))
    }
  }
  runBin('typescript', 'tsc', ['--noEmit'])
  runBin('vite', 'vite', ['build'])
  stage = 'check packaged exports, documentation and styles'
  const installed = join(work, 'node_modules/@ethengod/ui')
  // The source distribution must include the exact vendored modules and
  // notices. Public typings, however, must not pull their internals into dist.
  if (existsSync(join(installed, 'dist/vendor'))) throw new Error('Private vendor files leaked into dist')
  for (const part of ['icons', 'motion', 'panels', 'classes']) {
    const dir = join('src/vendor', part)
    const manifest = readFileSync(join(dir, 'manifest.json'))
    if (!manifest.equals(readFileSync(join(installed, dir, 'manifest.json')))) {
      throw new Error('Packaged manifest differs for ' + part)
    }
    const { files } = JSON.parse(manifest.toString())
    if (!files['LICENSE.md']) throw new Error('Missing upstream license for ' + part)
    for (const [file, digest] of Object.entries(files)) {
      if (sha256(readFileSync(join(installed, dir, file))) !== digest) {
        throw new Error('Packaged source differs for ' + join(dir, file))
      }
    }
  }
  for (const target of Object.values(pkg.exports)) {
    for (const file of typeof target === 'string' ? [target] : Object.values(target)) if (!existsSync(join(installed, file))) throw new Error(`Missing public entry: ${file}`)
  }
  for (const file of ['AI_INTEGRATION.md', 'COMPONENTS.md', 'RECIPES.md', 'THIRD-PARTY.md', 'catalog.json', 'dist/styles.css', 'dist/glass.css', 'src/motion/licenses/motion-primitives.txt', 'src/motion/licenses/magic-ui.txt', 'src/glass/RADIX-COLORS-LICENSE.txt']) if (!existsSync(join(installed, file))) throw new Error(`Missing packaged file: ${file}`)
  const styles = readFileSync(join(installed, 'dist/styles.css'), 'utf8')
  if (/@import\s+["'](?:tailwindcss|@heroui)/.test(styles)) throw new Error('CSS still requires consumer-side Tailwind compilation')
  const glassStyles = readFileSync(join(installed, 'dist/glass.css'), 'utf8')
  if (/@import\s+["']/.test(glassStyles)) throw new Error('Glass CSS still has external imports')
  for (const [file, css] of [['styles.css', styles], ['glass.css', glassStyles]]) {
    for (const selector of ['.eu-textarea-meter', '.eu-toast-content', '.eu-scroll-frame', '.eu-commands', '.eu-data-table', '.eu-calendar', '.eu-date-control', '.eu-pages', '.eu-crumbs', '.eu-kbd', '.eu-motion-sr-only', '.eu-animated-number', '.eu-content-transition', '.eu-stagger-list', '.eu-border-beam-light']) {
      if (!css.includes(selector)) throw new Error(`Missing compiled style ${selector} in ${file}`)
    }
  }
  for (const selector of ['.eu-glass-tab-panel', '.eu-glass-popover', '.eu-glass-checkbox', '.eu-toast-surface']) {
    if (!glassStyles.includes(selector)) throw new Error('Missing glass component style ' + selector)
  }
  stage = 'check basic consumer bundle'
  const modules = JSON.parse(readFileSync(join(work, 'included-modules.json'), 'utf8'))
  if (!modules.length) throw new Error('Bundler did not expose rendered modules; cannot verify optional runtime boundary')
  // The basic form needs no Drawer gestures, search scrollbars or notification manager.
  const unwanted = modules.filter(id => /\/motion(?:-dom|-utils)?\/|\/framer-motion\/|glass-runtime|react-resizable-panels|\/@base-ui\/react\/(?:scroll-area|toast)\/|\/@heroui\/react\/dist\/components\/drawer\//.test(id.replaceAll('\\', '/')))
  if (unwanted.length) throw new Error(`Unused runtime in basic consumer: ${unwanted.join(', ')}`)
  stage = 'build standalone default search consumer'
  writeFileSync(join(work, 'search.config.js'), `import basic from './vite.config.js'; export default {...basic,build:{outDir:'dist-search',rolldownOptions:{input:'search.html'}}};`)
  runBin('vite', 'vite', ['build', '--config', 'search.config.js'])
  const searchModules = JSON.parse(readFileSync(join(work, 'included-modules.json'), 'utf8'))
  if (!searchModules.length || searchModules.some(id => /glass-runtime|[/\\]dist[/\\]glass(?:[./\\])/.test(id))) {
    throw new Error('Standalone default search must bundle without the glass runtime')
  }
  // Both entry points share a chunk with the calendar. Check its rendered
  // dependencies to catch regressions even if the chunk filenames change.
  for (const entry of ['toast-default', 'toast-glass', 'popover-glass']) {
    stage = 'check standalone ' + entry + ' consumer'
    writeFileSync(join(work, 'minimal.config.js'), `import basic from './vite.config.js';
export default {...basic,build:{outDir:'dist-${entry}',rolldownOptions:{input:'${entry}.tsx'}}};
`)
    runBin('vite', 'vite', ['build', '--config', 'minimal.config.js'])
    const included = JSON.parse(readFileSync(join(work, 'included-modules.json'), 'utf8')).map(moduleName)
    const toast = entry.startsWith('toast-')
    const unrelated = included.filter(id =>
      /\/@internationalized\/date\/|\/@base-ui\/react\/scroll-area\/|\/react-aria-components\/.*\/(?:Calendar|DatePicker)\./.test(id) ||
      (toast && /\/react-aria-components\/.*\/(?:Menu|Tooltip)\./.test(id)))
    if (!included.length || included.some(id => id.includes('/@base-ui/react/toast/')) !== toast || unrelated.length) {
      throw new Error(`Unexpected ${entry} bundle: ${unrelated.join(', ')}`)
    }
  }
  writeFileSync(join(work, 'glass.config.js'), `export default {build:{outDir:'dist-glass',rolldownOptions:{input:'glass.html'}}};`)
  runBin('vite', 'vite', ['build', '--config', 'glass.config.js'])
  writeFileSync(join(work, 'api.config.js'), `export default {build:{outDir:'dist-api',lib:{entry:'api-check.tsx',formats:['es'],fileName:'api'},minify:false}};`)
  runBin('vite', 'vite', ['build', '--config', 'api.config.js'])

  stage = 'check packaged font assets'
  for (const dir of ['dist', 'dist-glass']) {
    const assets = join(work, dir, 'assets')
    for (const name of [...bundledFonts, ...(fontInput ? ['MiSansVF.ttf'] : [])]) {
      const source = name === 'MiSansVF.ttf' ? resolve(fontInput) : join(installed, 'src/fonts', name)
      const asset = readdirSync(assets).find(path => path.startsWith(name.split('.')[0] + '-'))
      if (!asset || sha256(readFileSync(join(assets, asset))) !== sha256(readFileSync(source))) {
        throw new Error(dir + ' missing original font ' + name)
      }
    }
  }
  if (fontInput) {
    stage = 'offline font rendering'
    execFileSync(process.execPath, [join(import.meta.dirname, 'check-font-consumer.mjs'), work], { stdio: 'inherit' })
  }

  if (browserCheck) {
    stage = 'exercise each installed style independently'
    for (const entry of ['default', 'glass']) {
      writeFileSync(join(work, 'controls.config.js'), `export default {build:{outDir:'dist-${entry}-check',rolldownOptions:{input:'${entry}-check.html'}}};`)
      runBin('vite', 'vite', ['build', '--config', 'controls.config.js'])
    }
    execFileSync(process.execPath, [join(import.meta.dirname, 'check-installed-controls.mjs'), work], { stdio: 'inherit' })
  }
  stage = 'measure packed tarball and basic JavaScript'
  const assets = join(work, 'dist/assets')
  const basicJavaScript = readdirSync(assets).filter(file => file.endsWith('.js')).sort().map(file => {
    const bytes = readFileSync(join(assets, file))
    return { file, bytes: bytes.length, sha256: sha256(bytes) }
  })
  if (basicJavaScript.length === 0) throw new Error('Missing JavaScript in the basic consumer build')
  return {
    passed: true,
    fonts: { bundledFallback: true, offlineMiSansTest: Boolean(fontInput) },
    package: packed.filename,
    packageSha256: sha256(readFileSync(tar)),
    packedSize: packed.size,
    unpackedSize: packed.unpackedSize,
    checks: [
      'install exact gallery download via relative vendor path', 'all public files present', 'all public TypeScript exports',
      'all public runtime exports bundled', 'registry components typechecked against installed package',
      'installed catalog CLI search', 'production Vite build without a Tailwind plugin',
      'standalone default searches build without glass runtime', 'independent glass consumer uses glass.css only', 'all new glass control props typechecked against installed package',
      'standalone toasts and glass popover exclude calendar and scroll area',
      'packaged AI documentation and source notices', 'no motion, glass, toast, ScrollArea, Drawer or resizable runtime in basic consumer',
      ...(browserCheck ? ['installed controls in Chromium with separate default and glass CSS'] : []),
    ],
    exports: catalog.entries.length,
    modules: modules.length,
    renderedModules: modules.map(moduleName).sort(),
    basicJavaScript,
  }
}

const failures = []
let result
try {
  result = verifyConsumer()
} catch (error) {
  failures.push({ stage, error })
}
try {
  const target = realpathSync(work)
  if (target !== work || dirname(target) !== temporaryRoot || !basename(target).startsWith(prefix)) {
    throw new Error('The temporary consumer directory moved')
  }
  rmSync(target, { recursive: true, maxRetries: 5, retryDelay: 150 })
} catch (error) {
  failures.push({ stage: 'remove temporary consumer', error })
}
if (failures.length) {
  // Keep the last successful build evidence. The terminal carries the full
  // command output, which may include local paths or registry configuration.
  publishReport('consumer-check-failure.json', {
    passed: false,
    failures: failures.map(({ stage, error }) => ({
      stage,
      exitStatus: typeof error.status === 'number' ? error.status : undefined,
      code: typeof error.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? error.code : undefined,
      diagnostics: [...new Set(String(error.stdout ?? '').match(/\bTS\d{3,5}\b/g) ?? [])],
    })),
  })
  if (failures.length === 1) throw failures[0].error
  throw new AggregateError(failures.map(failure => failure.error), 'Consumer verification and cleanup failed')
}
publishReport('consumer-check.json', result)
console.log(`Consumer verified: ${result.package}; ${result.modules} rendered modules; optional runtimes absent.`)
