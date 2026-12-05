import { useEffect, useState, type ComponentType } from 'react'
import { ShellButton } from '../shell/skin.js'
import coast from '../samples/little-bahama-bank.jpg'
import './skeleton-preview.css'

type PlaceholderProps = { className?: string; 'aria-hidden'?: true }

export function SkeletonPreview({ Placeholder }: { Placeholder: ComponentType<PlaceholderProps> }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [waitingCue, setWaitingCue] = useState(false)
  const [inspectSkeleton, setInspectSkeleton] = useState(false)

  useEffect(() => {
    let current = true
    const cueTimer = window.setTimeout(() => { if (current) setWaitingCue(true) }, 180)
    const image = new Image()
    image.src = coast
    function finish(next: 'ready' | 'error') {
      window.clearTimeout(cueTimer)
      if (current) setStatus(next)
    }
    image.decode().then(() => finish('ready'), () => finish('error'))
    return () => { current = false; window.clearTimeout(cueTimer) }
  }, [attempt])

  const pending = status === 'loading'
  const showSkeleton = inspectSkeleton || pending
  function retry() {
    setStatus('loading')
    setWaitingCue(false)
    setAttempt(value => value + 1)
  }

  return <div className="eu-show-skeleton">
    <div className="eu-show-skeleton-frame" aria-busy={showSkeleton}>
      <div className="eu-show-skeleton-item eu-show-skeleton-placeholder" aria-hidden="true"
        data-visible={showSkeleton && (!pending || waitingCue || inspectSkeleton) || undefined}>
        <Placeholder className="eu-show-skeleton-cover" aria-hidden />
        <div className="eu-show-skeleton-copy">
          <Placeholder className="eu-show-skeleton-title" aria-hidden />
          <Placeholder className="eu-show-skeleton-caption" aria-hidden />
        </div>
      </div>
      {status === 'ready' && <figure className="eu-show-skeleton-item eu-show-skeleton-content"
        data-visible={!showSkeleton || undefined} aria-hidden={showSkeleton || undefined}>
        <img className="eu-show-skeleton-cover" src={coast} alt="小巴哈马浅滩的卫星照片" />
        <figcaption className="eu-show-skeleton-copy"><strong>小巴哈马浅滩</strong><span>NASA 地球观测影像</span></figcaption>
      </figure>}
      {status === 'error' && !inspectSkeleton && <p className="eu-show-skeleton-error" role="alert">封面载入失败</p>}
    </div>
    <div className="eu-show-skeleton-actions">
      <ShellButton variant="secondary" onPress={() => setInspectSkeleton(value => !value)}>
        {inspectSkeleton ? '查看封面' : '查看骨架'}
      </ShellButton>
      {status === 'error' && !inspectSkeleton && <ShellButton variant="secondary" onPress={retry}>重试</ShellButton>}
    </div>
  </div>
}
