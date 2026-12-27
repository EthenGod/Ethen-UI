import { useLayoutEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { Skeleton, Theme } from '@ethengod/ui'
import { GlassSkeleton, GlassTheme } from '@ethengod/ui/glass'

const params = new URLSearchParams(location.search)
const glass = params.get('style') === 'glass'
const Frame = glass ? GlassTheme : Theme
const Block = glass ? GlassSkeleton : Skeleton

// Keep previously mounted rows in place as album metadata arrives in batches.
function album(i: number) {
  return <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, height: 80 }}>
    <Block animationType="shimmer" style={{ width: 60, height: 60 }} />
    <div>
      <Block animationType="shimmer" style={{ width: 160, height: 20 }} />
      <Block animationType="shimmer" style={{ width: 90, height: 16, marginTop: 8 }} />
    </div>
  </div>
}

function Albums() {
  const [rows, setRows] = useState(() => Array.from({ length: Number(params.get('rows')) }, (_, i) => album(i)))
  useLayoutEffect(() => {
    Object.assign(window, { addAlbum: () => flushSync(() => setRows(items => [...items, album(items.length)])) })
  }, [])
  return <main>{rows}</main>
}

createRoot(document.querySelector('#root')!).render(<Frame><Albums /></Frame>)
