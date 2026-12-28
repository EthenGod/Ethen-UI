import type { CSSProperties } from 'react'
import { Sun, Volume2, VolumeX } from '../../src/vendor/icons/index.js'

/** The waves and rays report the control's value, not a looping hover effect. */
export function LevelIcon({ kind, value, size = 16 }: { kind: 'volume' | 'brightness'; value: number; size?: number }) {
  const Glyph = kind === 'brightness' ? Sun : value <= 0 ? VolumeX : Volume2
  return <Glyph size={size} aria-hidden="true" data-eu-icon-level={kind} data-muted={Glyph === VolumeX || undefined}
    style={{ '--eu-icon-level': Math.max(0, Math.min(1, value / 100)) } as CSSProperties} />
}
