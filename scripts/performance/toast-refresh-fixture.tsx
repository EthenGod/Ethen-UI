import { useLayoutEffect } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { Theme, ToastProvider, useToast, useToastHistory } from '@ethengod/ui'
import { GlassTheme, GlassToastProvider, useGlassToast, useGlassToastHistory } from '@ethengod/ui/glass'

const params = new URLSearchParams(location.search)
const glass = params.get('style') === 'glass'
const Frame = glass ? GlassTheme : Theme
const Provider = glass ? GlassToastProvider : ToastProvider
const useMessages = glass ? useGlassToast : useToast
const useRecords = glass ? useGlassToastHistory : useToastHistory
const count = Number(params.get('count'))
const id = String(Math.floor(count / 2))

function Messages() {
  const api = useMessages()
  const records = useRecords()
  useLayoutEffect(() => {
    Object.assign(window, { update: (title: string) => api.update(id, { title }) })
  }, [api])
  return <>
    <button onClick={() => {
      for (let i = 0; i < count; i++) api.add({ id: String(i), title: '影集 ' + i, tone: 'success' })
    }}>收藏影集</button>
    <output>{records.length} / {records[0]?.title}</output>
  </>
}

const root = createRoot(document.getElementById('root')!)
let revision = 0
function render() {
  root.render(<Frame mode="dark">
    <Provider historyDuration={300000} timeout={0}>
      <Messages /><span id="revision">{++revision}</span>
    </Provider>
  </Frame>)
}

async function refresh(mode: 'host' | 'message', steps: number) {
  const shown: string[] = []
  const row = document.querySelectorAll('.eu-toast-title')[count - 1 - Number(id)]
  const host = document.querySelector('#revision')!
  let flushMs = 0
  for (let i = 0; i < steps; i++) {
    const before = performance.now()
    flushSync(() => {
      if (mode === 'host') render()
      else (window as Window & { update: (title: string) => void }).update('更新 ' + i)
    })
    flushMs += performance.now() - before
    await new Promise(requestAnimationFrame)
    shown.push((mode === 'host' ? host : row).textContent!)
  }
  return { shown, flushMs, revision }
}

Object.assign(window, { refresh })
render()
