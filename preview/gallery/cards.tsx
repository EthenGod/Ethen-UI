import { Code2, Maximize2 } from 'lucide-react'
import { ShellButton, ShellSurface } from '../shell/skin.js'
import type { ShowcaseItem } from './types.js'

export type LibraryStyle = 'default' | 'glass'
export type InspectMode = 'preview' | 'code'
export type InspectHandler = (item: ShowcaseItem, mode: InspectMode, trigger: HTMLButtonElement) => void

export function ComponentCard({ item, onInspect }: { item: ShowcaseItem; onInspect: InspectHandler; index: number }) {
  const Preview = item.Preview
  return <ShellSurface className="eu-suite-card" role="article" data-component={item.id} aria-labelledby={'title-' + item.id}>
    <header className="eu-suite-card-head">
      <h2 id={'title-' + item.id}>{item.title}</h2>
      <ShellButton isIconOnly aria-label={'查看 ' + item.name + ' 代码'} title="使用代码" onPress={event => onInspect(item, 'code', event.target as HTMLButtonElement)}><Code2 size={17} /></ShellButton>
    </header>
    <div className={'eu-show-stage eu-suite-stage ' + (item.stageClassName ?? '')}><Preview /></div>
    <footer className="eu-suite-card-foot"><code>{item.name}</code><ShellButton aria-label={'放大 ' + item.name + ' 预览'} onPress={event => onInspect(item, 'preview', event.target as HTMLButtonElement)}>展开预览<Maximize2 size={13} /></ShellButton></footer>
  </ShellSurface>
}
export function matchesQuery(item: ShowcaseItem, query: string) {
  return !query || [item.name, item.title, item.description, ...item.tags].join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
}
