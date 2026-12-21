import { useCallback, useEffect, useState } from 'react'
import { Notice } from '../../src/components/index.js'
import type { LibraryStyle } from '../gallery/cards.js'
import { ShellButton } from './skin.js'

export const currentLibrary = (): LibraryStyle => location.hash === '#glass' ? 'glass' : 'default'
export const initialDisplay = (): LibraryStyle | null => currentLibrary() === 'glass' ? null : 'default'

export function useLibraryRequest(historyMode: 'replace' | 'push', beforeNavigation?: () => void) {
  const [requested, setRequested] = useState(currentLibrary)
  const [loadFailed, setLoadFailed] = useState(false)
  useEffect(() => {
    const sync = () => {
      if (location.hash && location.hash !== '#glass' && location.hash !== '#default') return
      // A reduced-motion swap can commit between native hashchange
      // listeners. Capture focus in the same task, before updating state.
      beforeNavigation?.()
      const next = currentLibrary()
      if (next === 'default') setLoadFailed(false)
      setRequested(next)
    }
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [beforeNavigation])

  function choose(next: LibraryStyle) {
    if (next === requested) return
    if (next === 'default') setLoadFailed(false)
    setRequested(next)
    if (historyMode === 'push') location.hash = next
    else history.replaceState(history.state, '', '#' + next)
  }

  const returnToDefault = useCallback(() => {
    history.replaceState(history.state, '', '#default')
    setRequested('default')
    setLoadFailed(true)
  }, [])
  return { requested, choose, loadFailed, returnToDefault }
}

export function SkinLoadNotice({ retry, pending, freshHref }: { retry: () => void; pending: boolean; freshHref: string }) {
  return <Notice tone="warning" title="液态玻璃未能加载" className="eu-preview-load-notice"
    action={<ShellButton variant="secondary" isDisabled={pending} onPress={retry}>{pending ? '正在重试…' : '重试加载'}</ShellButton>}>
    当前内容仍可编辑。也可<a href={freshHref} target="_blank" rel="noopener">在新标签页重新加载</a>。
  </Notice>
}
