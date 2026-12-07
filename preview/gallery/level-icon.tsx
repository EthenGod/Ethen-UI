import type { CSSProperties } from 'react'
import { Sun, Volume2 } from 'lucide-react'

/** The waves and rays report the control's value, not a looping hover effect. */
export function LevelIcon({ kind, value, size = 16 }: { kind: 'volume' | 'brightness'; value: number; size?: number }) {
  const Glyph = kind === 'volume' ? Volume2 : Sun
  return <Glyph size={size} aria-hidden="true" data-eu-icon-level={kind}
    style={{ '--eu-icon-level': Math.max(0, Math.min(1, value / 100)) } as CSSProperties} />
}
