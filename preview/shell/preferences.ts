import { useEffect, useLayoutEffect } from 'react'
import { useTheme, type ColorMode } from '../../src/theme.js'
import { mountSceneLight } from '../../src/lib/scene-light.js'
import type { LibraryStyle } from '../gallery/cards.js'

interface Preferences { mode: ColorMode; reduced: boolean; scene: string }

export function usePreviewScene(library: LibraryStyle | null, scene?: string) {
  const { portalContainer, reducedMotion, resolvedMode } = useTheme()
  useEffect(() => {
    // GlassTheme owns the light in its own material scope.
    if (library === 'default' && portalContainer && !reducedMotion) return mountSceneLight(portalContainer)
  }, [library, portalContainer, reducedMotion])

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
    mode: mode === 'dark' || mode === 'system' ? mode : 'light',
    reduced: query.get('motion') === 'reduced',
    scene: scene === 'blue' || scene === 'neutral' ? scene : 'ribbon',
  }
}

export function previewHref(library: LibraryStyle, sample: boolean, { mode, reduced, scene }: Preferences) {
  const params = sample ? ['sample'] : []
  if (mode !== 'light') params.push('mode=' + mode)
  if (reduced) params.push('motion=reduced')
  if (scene !== 'ribbon') params.push('scene=' + scene)
  return '?' + params.join('&') + '#' + library
}
