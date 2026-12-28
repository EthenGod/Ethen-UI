import { useLayoutEffect, useRef, useState } from 'react'
import { SuccessIcon } from '../gallery/success-icon.js'
import { Copy } from '../../src/vendor/icons/index.js'
import { ShellButton } from './skin.js'

export function Brand() { return <><span className="eu-suite-mark" data-eu-icon-action="home" aria-hidden="true"><i /><i /><i /></span><span>Ethen<span className="eu-suite-brand-light"> UI</span></span></> }

export function CopyCode({ code }: { code: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const latest = useRef(0)
  useLayoutEffect(() => {
    setStatus('idle')
    return () => { latest.current++; clearTimeout(timer.current) }
  }, [code])
  async function copy() {
    const attempt = ++latest.current
    clearTimeout(timer.current)
    try {
      await navigator.clipboard.writeText(code)
    } catch {
      if (attempt === latest.current) setStatus('failed')
      return
    }
    if (attempt !== latest.current) return
    setStatus('copied')
    timer.current = setTimeout(() => setStatus('idle'), 2400)
  }
  return <div className="eu-suite-copy"><ShellButton variant="secondary" onPress={copy}>
    {status === 'copied' ? <SuccessIcon size={16} /> : <Copy size={16} data-eu-icon-action="copy" aria-hidden="true" />}
    <span className="eu-suite-copy-label">{status === 'copied' ? '已复制' : '复制代码'}</span>
  </ShellButton><span role="status" className={status === 'failed' ? 'eu-suite-copy-error' : 'eu-suite-sr'}>{status === 'failed' ? '请选中下方代码复制。' : status === 'copied' ? '代码已复制' : ''}</span></div>
}
