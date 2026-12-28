import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

export const dependencyLicensesFile = '.vite/ethen-dependency-licenses.json'
export const previewNoticesFile = 'NOTICE.txt'

const sourceNotices = [
  'LICENSE',
  'THIRD-PARTY.md',
  'docs/licenses/Base-UI-MIT.txt',
  'docs/licenses/HeroUI-Apache-2.0.txt',
  'docs/licenses/Lucide-ISC.txt',
  'docs/licenses/Open-Sans-OFL.txt',
  'docs/licenses/Noto-Sans-CJK-OFL.txt',
  'docs/licenses/Noto-Sans-Mono-OFL.txt',
  'docs/licenses/shadcn-MIT.txt',
  'src/glass/RADIX-COLORS-LICENSE.txt',
  'src/motion/licenses/magic-ui.txt',
  'src/motion/licenses/motion-primitives.txt',
  'src/vendor/classes/LICENSE.md',
  'src/vendor/motion/LICENSE.md',
  'src/vendor/panels/LICENSE.md',
]

function formatNotices(root, dependencyManifest) {
  const read = name => readFileSync(resolve(root, name), 'utf8').trimEnd()
  const dependencies = JSON.parse(typeof dependencyManifest === 'string' ? dependencyManifest : Buffer.from(dependencyManifest).toString('utf8'))
  if (!Array.isArray(dependencies) || dependencies.length === 0) {
    throw new Error('The preview dependency license manifest is empty.')
  }
  // Vite discovers packages from bundled modules. Keep Tailwind's license as
  // well, because generated styles may include Preflight but no JS module.
  const tailwind = JSON.parse(read('node_modules/tailwindcss/package.json'))
  if (!dependencies.some(({ name, version }) => name === tailwind.name && version === tailwind.version)) {
    dependencies.push({
      name: tailwind.name, version: tailwind.version, identifier: tailwind.license,
      text: read('node_modules/tailwindcss/LICENSE'),
    })
  }

  const byText = new Map()
  for (const { name, version, identifier, text } of dependencies) {
    if (!name || !version || typeof text !== 'string' || !text.trim()) {
      throw new Error(`The preview dependency ${name ?? '?'}@${version ?? '?'} lacks full license text.`)
    }
    const licenses = byText.get(text) ?? []
    licenses.push(`${name}@${version}${identifier ? ' (' + identifier + ')' : ''}`)
    byText.set(text, licenses)
  }
  const project = sourceNotices.map(name => `--- ${name} ---\n\n${read(name)}`)
  const bundled = [...byText].map(([text, labels]) => `--- ${labels.join(', ')} ---\n\n${text}`)
  return ['Ethen UI — 预览许可与来源 / Preview licenses and attribution',
    '项目及移植来源 / Project and adapted sources', ...project,
    '打包依赖 / Bundled dependencies', ...bundled,
  ].join('\n\n') + '\n'
}

/** @returns {import('vite').Plugin} */
export function previewNotices() {
  let root, write
  return {
    name: 'ethen-preview-notices',
    apply: 'build',
    configResolved(config) { root = config.root; write = config.build.write },
    transformIndexHtml() {
      if (!write) return
      return [{ tag: 'link', attrs: { rel: 'license', href: './' + previewNoticesFile }, injectTo: 'head' }]
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const manifest = bundle[dependencyLicensesFile]
        if (!manifest || manifest.type !== 'asset') throw new Error('Missing Vite preview dependency license manifest.')
        this.emitFile({
          type: 'asset', fileName: previewNoticesFile, source: formatNotices(root, manifest.source),
        })
        // The combined notice replaces Vite's intermediate JSON asset.
        delete bundle[dependencyLicensesFile]
      },
    },
  }
}
