import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
let html = readFileSync('preview-dist/index.html', 'utf8')
html = html.replace(/<script\b([^>]*)\bsrc="([^"]+)"([^>]*)><\/script>/g, (_match, before, src, after) => {
  const code = readFileSync(resolve('preview-dist', src.replace(/^\.\//, '')), 'utf8')
  if (/\bimport\s*\(\s*["']\.\//.test(code) || /\bfrom\s*["']\.\//.test(code)) throw new Error('Preview still has external JavaScript chunks')
  return `<script type="module">${code.replace(/<\/script/gi, '<\\/script')}</script>`
})
html = html.replace(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_match, href) => `<style>${readFileSync(resolve('preview-dist', href.replace(/^\.\//, '')), 'utf8').replace(/<\/style/gi, '<\\/style')}</style>`)
html = html.replace(/<link\b[^>]*rel="modulepreload"[^>]*>/g, '')
writeFileSync('preview-dist/Ethen-UI-Preview.html', html)
console.log('Created preview-dist/Ethen-UI-Preview.html')
