import { act, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AnimatedNumber, BorderBeam, ContentTransition, MotionProvider, Reveal, StaggerList, useReducedMotionPreference } from '../src/motion/index.js'
import { GlassTheme } from '../src/glass/index.js'
import { Theme } from '../src/theme.js'
import { useStaticMotion } from '../src/lib/theme-motion.js'

beforeEach(() => {
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: (media: string) => ({ media, matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }) })
})

function mediaPreferences() {
  const queries = new Map<string, { matches: boolean; listeners: Set<() => void>; addEventListener: ReturnType<typeof vi.fn>; removeEventListener: ReturnType<typeof vi.fn> }>()
  vi.spyOn(window, 'matchMedia').mockImplementation(query => {
    if (!queries.has(query)) {
      const listeners = new Set<() => void>()
      queries.set(query, { matches: false, listeners, addEventListener: vi.fn((_event, fn) => listeners.add(fn)), removeEventListener: vi.fn((_event, fn) => listeners.delete(fn)) })
    }
    return queries.get(query) as unknown as MediaQueryList
  })
  return {
    change(query: string, matches: boolean) {
      const media = queries.get(query)!
      act(() => { media.matches = matches; for (const notify of media.listeners) notify() })
    },
    // Count active subscriptions, including the last unmount.
    activeListeners: (query = '(prefers-reduced-motion: reduce)') => queries.get(query)?.listeners.size ?? 0,
  }
}

describe('optional motion', () => {
  function Preference() {
    return <output>{useReducedMotionPreference() ? '静止' : '动态'}</output>
  }

  it.each(['default', 'glass'])('keeps the %s motion preference across nested themes without changing siblings', outer => {
    function scene(motion: 'system' | 'reduced') {
      const children = <>
        <Theme mode="light" data-testid="inner"><Preference /></Theme>
        <GlassTheme mode="light" effects={false} data-testid="glass"><Preference /></GlassTheme>
      </>
      return <>
        {outer === 'glass' ? <GlassTheme mode="dark" motion={motion} effects={false}>{children}</GlassTheme>
          : <Theme mode="dark" motion={motion}>{children}</Theme>}
        <Theme><Preference /></Theme>
      </>
    }
    const view = render(scene('system'))
    expect(screen.getAllByText('动态')).toHaveLength(3)
    view.rerender(scene('reduced'))
    expect(screen.getByTestId('inner')).toHaveAttribute('data-reduce-motion', 'true')
    expect(screen.getByTestId('glass')).toHaveAttribute('data-eu-glass-reduced', 'true')
    expect(screen.getByTestId('inner')).toHaveAttribute('data-eu-mode', 'light')
    expect(screen.getByTestId('glass')).toHaveAttribute('data-dk-mode', 'light')
    expect(screen.getAllByText('静止')).toHaveLength(2)
    expect(screen.getByText('动态')).toBeVisible()
    view.rerender(scene('system'))
    expect(screen.getAllByText('动态')).toHaveLength(3)
    expect(screen.getByTestId('inner')).not.toHaveAttribute('data-reduce-motion')
    expect(screen.getByTestId('glass')).not.toHaveAttribute('data-eu-glass-reduced')
  })

  for (const provider of [true, false]) it('follows live GlassTheme motion with provider ' + provider, () => {
    const scene = (value: number, reduced: boolean) => {
      const contents = <>
        <Preference />
        <AnimatedNumber value={value} />
        <ContentTransition stateKey={value}><button>打开 {value}</button></ContentTransition>
      </>
      return <GlassTheme effects={false} motion={reduced ? 'reduced' : 'system'}>
        {provider ? <MotionProvider>{contents}</MotionProvider> : contents}
      </GlassTheme>
    }
    const view = render(scene(23, false))
    expect(screen.getByText('动态')).toBeInTheDocument()
    view.rerender(scene(50, true))
    expect(screen.getByText('静止')).toBeInTheDocument()
    expect(screen.getByText('50', { selector: '[aria-hidden="true"]' })).toBeInTheDocument()
    view.rerender(scene(82, true))
    expect(screen.queryByText('打开 50')).toBeNull()
    expect(screen.getByRole('button', { name: '打开 82' })).toBeEnabled()
    expect(screen.getByText('82', { selector: '.eu-motion-sr-only' })).toBeInTheDocument()
    view.rerender(scene(82, false))
    expect(screen.getByText('动态')).toBeInTheDocument()
  })

  it('honours the application reduced-motion setting and exposes final numbers to assistive technology', () => {
    const view = render(<Theme motion="reduced"><MotionProvider><Reveal data-testid="reveal"><AnimatedNumber value={1200} locales="en-US" /></Reveal><StaggerList><button>立即操作</button></StaggerList></MotionProvider></Theme>)
    expect(screen.getByTestId('reveal')).not.toHaveStyle({ opacity: '0' })
    expect(screen.getByText('1,200', { selector: '.eu-motion-sr-only' })).toBeInTheDocument()
    view.rerender(<Theme motion="reduced"><MotionProvider><Reveal data-testid="reveal"><AnimatedNumber value={9600} locales="en-US" /></Reveal><StaggerList><button>立即操作</button></StaggerList></MotionProvider></Theme>)
    expect(screen.getByText('9,600', { selector: '.eu-motion-sr-only' })).toBeInTheDocument()
    expect(screen.getByText('9,600', { selector: '[aria-hidden="true"]' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '立即操作' })).toBeEnabled()
    view.rerender(<MotionProvider reducedMotion="always"><AnimatedNumber value={1.5} locales="en-US" format={{ minimumFractionDigits: 2 }} /></MotionProvider>)
    expect(screen.getByText('1.50', { selector: '.eu-motion-sr-only' })).toBeInTheDocument()
  })

  it('reveals content taller than the viewport even when only a small fraction fits', () => {
    const saved = window.IntersectionObserver
    const enter = vi.fn()
    let emit!: (entry: Partial<IntersectionObserverEntry>) => void
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: IntersectionObserverCallback) {
        emit = entry => callback([entry as IntersectionObserverEntry], this as unknown as IntersectionObserver)
      }
      observe() {}
      disconnect() {}
    })
    try {
      const view = render(<Reveal onViewportEnter={enter}>长文</Reveal>)
      emit({isIntersecting:false,intersectionRatio:0})
      expect(enter).not.toHaveBeenCalled()
      emit({isIntersecting:true,intersectionRatio:.03})
      expect(enter).toHaveBeenCalledTimes(1)
      view.unmount()
    } finally { vi.stubGlobal('IntersectionObserver', saved) }
  })

  it('responds to a system preference change while mounted and unsubscribes on disposal', async () => {
    const media = mediaPreferences()
    const view = render(<MotionProvider><AnimatedNumber value={42} /><Reveal data-testid="revealed">内容</Reveal></MotionProvider>)
    expect(media.activeListeners()).toBeGreaterThan(0)
    media.change('(prefers-reduced-motion: reduce)', true)
    expect(screen.getByText('42', { selector: '[aria-hidden="true"]' }).tagName).toBe('SPAN')
    await waitFor(() => expect(screen.getByTestId('revealed')).not.toHaveStyle({ opacity: '0' }))
    view.unmount()
    expect(media.activeListeners()).toBe(0)
  })

  it('delivers a queued system change when another root renders before the change event', () => {
    let darkAndReduced = false
    const waiting = new Set<() => void>()
    vi.spyOn(window, 'matchMedia').mockImplementation(media => {
      // Model Chromium. A .matches read advances this list's last value
      // before the browser checks whether to dispatch its change event.
      let last = darkAndReduced
      const listeners = new Set<() => void>()
      function dispatch() {
        if (last === darkAndReduced) return
        last = darkAndReduced
        for (const listener of listeners) listener()
      }
      return {
        media,
        get matches() { return last = darkAndReduced },
        addEventListener(_type: string, fn: () => void) { listeners.add(fn); waiting.add(dispatch) },
        removeEventListener(_type: string, fn: () => void) {
          listeners.delete(fn)
          if (!listeners.size) waiting.delete(dispatch)
        },
      } as unknown as MediaQueryList
    })
    const first = render(<Theme mode="system" />)
    const second = render(<GlassTheme mode="system" effects={false} data-testid="sibling" />)
    const sibling = screen.getByTestId('sibling')
    for (const value of [true, false]) {
      darkAndReduced = value
      first.rerender(<Theme mode="system" />)
      act(() => { for (const dispatch of waiting) dispatch() })
      expect(sibling.dataset.dkMode).toBe(value ? 'dark' : 'light')
      expect(sibling.hasAttribute('data-eu-glass-reduced')).toBe(value)
    }
    first.unmount()
    second.unmount()
    expect(waiting.size).toBe(0)
  })

  it('shares and releases the collection motion query across roots and live preference changes', () => {
    const media = mediaPreferences()
    function State() {
      return <output>{useStaticMotion() ? '静止' : '动态'}</output>
    }
    const query = '(prefers-reduced-motion: reduce), (forced-colors: active)'
    const first = render(<State />)
    const second = render(<GlassTheme effects={false}><State /><State /></GlassTheme>)
    expect(media.activeListeners(query)).toBe(1)
    media.change(query, true)
    expect(screen.getAllByText('静止')).toHaveLength(3)
    first.unmount()
    media.change(query, false)
    expect(screen.getAllByText('动态')).toHaveLength(2)
    second.rerender(<GlassTheme effects={false} motion="reduced"><State /><State /></GlassTheme>)
    expect(screen.getAllByText('静止')).toHaveLength(2)
    expect(media.activeListeners(query)).toBe(0)
    second.rerender(<GlassTheme effects={false}><State /></GlassTheme>)
    expect(media.activeListeners(query)).toBe(1)
    second.unmount()
    expect(media.activeListeners(query)).toBe(0)
  })

  it('removes the outgoing state synchronously with motion reduced', () => {
    const content = (state: string) => <MotionProvider reducedMotion="always"><ContentTransition stateKey={state}>
      <button>{state}</button></ContentTransition></MotionProvider>
    const view = render(content('初稿'))
    view.rerender(content('已应用'))
    expect(screen.queryByText('初稿')).toBeNull()
    expect(screen.getByRole('button', { name: '已应用' })).toBeEnabled()
    expect(view.container.querySelector('[inert]')).toBeNull()
  })

  it('keeps the selection when a radio group outside a form reappears mid-exit', () => {
    const group = (step: number) => <ContentTransition stateKey={step}>
      <input type="radio" name="view" aria-label={'列表' + step} defaultChecked />
      <input type="radio" name="view" aria-label={'卡片' + step} />
    </ContentTransition>
    const view = render(group(0))
    const cards = screen.getByLabelText('卡片0')
    act(() => cards.click())
    view.rerender(group(1))
    expect(screen.getByLabelText('列表1')).toBeChecked()
    view.rerender(group(0))
    expect(screen.getByLabelText('卡片0')).toBe(cards)
    expect(cards).toBeChecked()
  })

  it('submits and validates only current fields throughout a rapid reversal', () => {
    function fields(step: number) {
      return <>
        <form id="attachments" />
        <form id="draft">
          <ContentTransition stateKey={step}>
            <input name="title" required defaultValue={step === 0 ? '' : '照片' + step} />
            <input type="radio" name="choice" value={step} defaultChecked />
            <input name="file" form="attachments" defaultValue={'海岸' + step} />
            <button type="submit">保存 {step}</button>
          </ContentTransition>
        </form>
      </>
    }
    const view = render(fields(0))
    const draft = view.container.querySelector<HTMLFormElement>('#draft')!
    const attachments = view.container.querySelector<HTMLFormElement>('#attachments')!
    const original = draft.querySelector('input')
    for (const step of [1, 2, 0, 1]) {
      view.rerender(fields(step))
      expect(draft.querySelector('[inert]')).toBeTruthy()
      if (step === 0) expect(draft.querySelector('[name="title"]:not([form])')).toBe(original)
      expect(draft.checkValidity()).toBe(step !== 0)
      expect(new FormData(draft).getAll('title')).toEqual([step === 0 ? '' : '照片' + step])
      expect(new FormData(draft).getAll('choice')).toEqual([String(step)])
      expect(new FormData(attachments).getAll('file')).toEqual(['海岸' + step])
      expect(Array.from(draft.elements).filter(field => field.tagName === 'BUTTON')).toEqual([screen.getByText('保存 ' + step)])
    }
  })

  it.each(['system', 'glass', 'provider'])('keeps the live editor and selection on a %s motion change', source => {
    const media = mediaPreferences()
    function scene(reduced: boolean) {
      const editor = <ContentTransition stateKey="draft">
        <input aria-label="图片说明" defaultValue="浅滩" />
      </ContentTransition>
      return source === 'glass'
        ? <GlassTheme effects={false} motion={reduced ? 'reduced' : 'system'}>{editor}</GlassTheme>
        : <MotionProvider reducedMotion={source === 'provider' && reduced ? 'always' : 'user'}>{editor}</MotionProvider>
    }
    const view = render(scene(false))
    const field = screen.getByRole<HTMLInputElement>('textbox', { name: '图片说明' })
    field.value = '浅滩与潮线'
    field.focus()
    field.setSelectionRange(1, 4, 'backward')
    for (const reduced of [true, false]) {
      if (source === 'system') media.change('(prefers-reduced-motion: reduce)', reduced)
      else view.rerender(scene(reduced))
      expect(screen.getByRole('textbox', { name: '图片说明' })).toBe(field)
      expect(field).toHaveFocus()
      expect(field).toHaveValue('浅滩与潮线')
      expect([field.selectionStart, field.selectionEnd, field.selectionDirection]).toEqual([1, 4, 'backward'])
    }
  })

  it('renders the final content when the browser cannot observe the viewport', () => {
    const restore = window.IntersectionObserver
    vi.stubGlobal('IntersectionObserver', undefined)
    try {
      const view = render(<><Reveal delay={1}>封面</Reveal><StaggerList delay={1}><button>打开</button></StaggerList></>)
      expect(screen.getByText('封面')).not.toHaveStyle({ opacity: '0' })
      expect(screen.getByRole('listitem')).not.toHaveStyle({ opacity: '0' })
      view.unmount()
    } finally { vi.stubGlobal('IntersectionObserver', restore) }
  })

  it('makes an outgoing panel inert while the next action is already available', async () => {
    const view = render(<ContentTransition stateKey="old"><button>旧状态操作</button></ContentTransition>)
    view.rerender(<ContentTransition stateKey="new"><button>新状态操作</button></ContentTransition>)
    expect(screen.getByRole('button', { name: '新状态操作' })).toBeEnabled()
    const old = screen.queryByText('旧状态操作')
    if (old) {
      expect(old.closest('[inert]')).not.toBeNull()
      expect(old.closest('[aria-hidden="true"]')).not.toBeNull()
    }
    await waitFor(() => expect(screen.queryByText('旧状态操作')).not.toBeInTheDocument())
  })

  it('does not run a decorative loop under reduced motion and removes visibility listeners', () => {
    const add = vi.spyOn(document, 'addEventListener')
    const remove = vi.spyOn(document, 'removeEventListener')
    const view = render(<MotionProvider reducedMotion="always"><div style={{ position: 'relative' }}><BorderBeam /></div></MotionProvider>)
    const beam = view.container.querySelector('.eu-border-beam')!
    expect(beam).toHaveAttribute('aria-hidden', 'true')
    expect(beam).toHaveAttribute('data-running', 'false')
    const subscriptions = add.mock.calls.filter(([event]) => event === 'visibilitychange')
    expect(subscriptions.length).toBeGreaterThan(0)
    view.unmount()
    for (const [, listener] of subscriptions) expect(remove).toHaveBeenCalledWith('visibilitychange', listener)
  })
})
