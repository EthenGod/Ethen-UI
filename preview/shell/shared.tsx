import { useEffect, useRef, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { ShellButton } from './skin.js'

export function Brand() { return <><span className="eu-suite-mark" aria-hidden="true"><i /><i /><i /></span><span>Ethen<span className="eu-suite-brand-light"> UI</span></span></> }

export function CopyCode({ code }: { code: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  async function copy() {
    clearTimeout(timer.current)
    try { await navigator.clipboard.writeText(code); setStatus('copied') } catch { setStatus('failed') }
    timer.current = setTimeout(() => setStatus('idle'), 2400)
  }
  return <div className="eu-suite-copy"><ShellButton variant="secondary" onPress={copy}>
    {status === 'copied' ? <Check size={15} /> : <Copy size={15} />}{status === 'copied' ? '已复制' : '复制代码'}
  </ShellButton><span role="status" className={status === 'failed' ? 'eu-suite-copy-error' : 'eu-suite-sr'}>{status === 'failed' ? '请选中下方代码复制。' : status === 'copied' ? '代码已复制' : ''}</span></div>
}
