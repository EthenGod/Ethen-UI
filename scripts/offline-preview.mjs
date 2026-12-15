import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { previewNoticesFile } from './preview-notices.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const destination = resolve(root, 'out/Ethen-UI-Preview.html')

// The website keeps lazy chunks. Offline delivery needs a separate build so its
// glass library does not depend on module requests from a file:// document.
const result = await build({
  root,
  configFile: resolve(root, 'vite.config.ts'),
  base: './',
  logLevel: 'warn',
  define: {
    // A file:// page cannot reliably force another local Markdown file to download.
    // Only the offline build embeds these small documents; the website serves files.
    'import.meta.env.ETHEN_OFFLINE_GUIDES': JSON.stringify(Object.fromEntries(
      ['README.md', 'AI_INTEGRATION.md'].map(name => [name,
        'data:text/markdown;charset=utf-8;base64,' + readFileSync(resolve(root, name)).toString('base64')]),
    )),
  },
  build: {
    write: false,
    emptyOutDir: false,
    copyPublicDir: false,
    cssCodeSplit: false,
    modulePreload: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    sourcemap: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
})

const output = (Array.isArray(result) ? result : [result]).flatMap(item => item.output ?? [])
const chunks = output.filter(item => item.type === 'chunk')
if (chunks.length !== 1 || !chunks[0].isEntry) {
  throw new Error(`Offline preview requires one JavaScript entry; received ${chunks.length}.`)
}
if (chunks.some(chunk => chunk.imports.length || chunk.dynamicImports.length)) {
  throw new Error('Offline preview still has external JavaScript imports.')
}
const assets = new Map(output.filter(item => item.type === 'asset').map(item => [
  item.fileName, typeof item.source === 'string' ? item.source : Buffer.from(item.source).toString('utf8'),
]))
let html = assets.get('index.html')
if (!html) throw new Error('Offline build did not emit index.html.')
const notices = assets.get(previewNoticesFile)
if (!notices) throw new Error('Offline build did not emit its license notices.')

function localName(href) {
  return decodeURIComponent(href.split(/[?#]/, 1)[0]).replace(/^\.?\//, '')
}
let scriptsInlined = 0
const scriptPlaceholder = '<!-- ethen-offline-entry -->'
html = html.replace(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/gi, (_tag, src) => {
  if (localName(src) !== chunks[0].fileName) throw new Error(`Unexpected offline script: ${src}`)
  scriptsInlined++
  return scriptPlaceholder
})

let stylesInlined = 0
html = html.replace(/<link\b[^>]*>/gi, tag => {
  const rel = tag.match(/\brel=["']([^"']+)["']/i)?.[1]
  if (rel === 'modulepreload' || rel === 'license') return ''
  if (rel !== 'stylesheet') return tag
  const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1]
  let css = href && assets.get(localName(href))
  if (typeof css !== 'string') throw new Error(`Missing offline stylesheet: ${href}`)
  // Both standalone themes own their font declarations. In a single file each
  // duplicated data URL would cost another complete base64 copy of the font.
  const faces = new Set()
  css = css.replace(/@font-face\{[^{}]*\}/g, face => {
    if (faces.has(face)) return ''
    faces.add(face)
    return face
  })
  if (/@import\s+(?:url\s*\(|["'])/i.test(css)) throw new Error('Offline CSS still contains an @import.')
  for (const match of css.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gi)) {
    const target = match[2].trim()
    if (target && !target.startsWith('#') && !target.startsWith('data:')) {
      throw new Error(`Offline CSS still references an external asset: ${target}`)
    }
  }
  stylesInlined++
  return `<style>${css.replace(/<\/style/gi, '<\\/style')}</style>`
})
if (scriptsInlined !== 1 || stylesInlined !== output.filter(item => item.type === 'asset' && item.fileName.endsWith('.css')).length) {
  throw new Error('Offline preview did not inline every JavaScript/CSS entry.')
}
if (/<script\b[^>]*\bsrc\s*=/i.test(html) || /<link\b[^>]*\brel=["'](?:stylesheet|modulepreload)["']/i.test(html)) {
  throw new Error('Offline HTML still has external JavaScript or stylesheet references.')
}
// Keep the notices readable in the document source but out of layout. Escape
// HTML syntax so source and license text remain inert and recoverable intact.
const escapedNotices = notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
html = html.replace('</body>', () => `<template id="ethen-ui-notices">${escapedNotices}</template></body>`)

// Inject JavaScript last so HTML-like strings inside its component examples
// cannot be mistaken for document tags by the replacements above.
html = html.replace(scriptPlaceholder, () => `<script type="module">${chunks[0].code.replace(/<\/script/gi, '<\\/script')}</script>`)

mkdirSync(dirname(destination), { recursive: true })
writeFileSync(destination, html)
console.log(`Created out/Ethen-UI-Preview.html (${scriptsInlined} JS bundle, ${stylesInlined} stylesheet, ${Buffer.byteLength(html)} bytes).`)
