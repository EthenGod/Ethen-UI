import type { ColorMode } from '../../src/theme.js'
import type { LibraryStyle } from '../gallery/cards.js'

interface Preferences { mode: ColorMode; reduced: boolean; scene: string }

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
