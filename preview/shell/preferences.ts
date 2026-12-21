import { useInsertionEffect, useLayoutEffect } from 'react'
import { useTheme, type ColorMode } from '../../src/theme.js'
import type { LibraryStyle } from '../gallery/cards.js'

interface Preferences { mode: ColorMode; reduced: boolean; scene: string }

export function usePreviewScene(library: LibraryStyle | null, scene?: string) {
  const { resolvedMode, reducedMotion } = useTheme()
  // Only page chrome depends on these values. Publish the committed theme
  // before layout reads, without re-matching html:has() on every cell edit,
  // focus change or inserted animation layer anywhere in the gallery.
  useInsertionEffect(() => {
    if (!library) return
    const root = document.documentElement
    root.dataset.euPreview = scene ? 'gallery' : 'sample'
    root.dataset.euPreviewLibrary = library
    root.dataset.euPreviewMode = resolvedMode
    if (scene) root.dataset.euPreviewScene = scene
    root.toggleAttribute('data-eu-preview-reduced', reducedMotion)
    return () => {
      delete root.dataset.euPreview
      delete root.dataset.euPreviewLibrary
      delete root.dataset.euPreviewMode
      delete root.dataset.euPreviewScene
      delete root.dataset.euPreviewReduced
    }
  }, [library, resolvedMode, reducedMotion, scene])

  useLayoutEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    if (!meta) return
    // CSS resolves the viewport base for this skin, including the flat material fallback.
    const sync = () => { meta.content = getComputedStyle(meta).backgroundColor }
    sync()
    const media = ['(prefers-reduced-transparency: reduce)', '(forced-colors: active)'].map(query => window.matchMedia(query))
    media.forEach(query => query.addEventListener('change', sync))
    return () => media.forEach(query => query.removeEventListener('change', sync))
  }, [library, resolvedMode, scene])
  return resolvedMode
}

export function initialPreferences(): Preferences {
  const query = new URLSearchParams(location.search)
  const mode = query.get('mode')
  const scene = query.get('scene')
  return {
    mode: mode === 'light' || mode === 'system' ? mode : 'dark',
    reduced: query.get('motion') === 'reduced',
    scene: scene === 'blue' || scene === 'neutral' ? scene : 'ribbon',
  }
}

export function previewHref(library: LibraryStyle, sample: boolean, { mode, reduced, scene }: Preferences) {
  const params = sample ? ['sample'] : []
  const rail = document.documentElement.dataset.euDocumentLayout
  if (rail === 'overlay' || rail === 'reserve') params.push('rail=' + rail)
  if (mode !== 'dark') params.push('mode=' + mode)
  if (reduced) params.push('motion=reduced')
  if (scene !== 'ribbon') params.push('scene=' + scene)
  return '?' + params.join('&') + '#' + library
}
