'use client'
import { Children, Fragment, isValidElement, useId, useMemo, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { classes } from './state.js'

export interface CommandItem {
  id: string
  label: string
  icon?: ReactNode
  group?: string
  keywords?: readonly string[]
  disabled?: boolean
  /** Local shortcut, e.g. Mod+K or Alt+Shift+P. */
  shortcut?: string
  children?: readonly CommandItem[]
}
type ItemSlot = Omit<CommandItem,'children'> & { children?: ReactNode }
type GroupSlot = { label:string; children:ReactNode }

// Declarative items carry data. They are read before rendering the listbox,
// so filtering and arrow navigation always use the same ordered collection.
function CommandOption(_props: ItemSlot) { return null }
function CommandGroup(_props: GroupSlot) { return null }
function readItems(children: ReactNode, group?: string): CommandItem[] {
  const items: CommandItem[] = []
  Children.forEach(children, child => {
    if (!isValidElement(child)) return
    if (child.type === Fragment || child.type === CommandGroup) {
      const props = child.props as GroupSlot
      items.push(...readItems(props.children, child.type === Fragment ? group : props.label))
    } else if (child.type === CommandOption) {
      const {children: nested, ...item} = child.props as ItemSlot
      items.push({...item, group:item.group ?? group, children:readItems(nested)})
    }
  })
  return items
}

export type CommandProps = ({ items: readonly CommandItem[]; children?:never } |
  { children: ReactNode; items?:never }) & {
  label: string
  onSelect: (item: CommandItem) => void
  onDismiss?: () => void
  placeholder?: string
  backLabel?: string
  empty?: ReactNode
  footer?: ReactNode
  renderItem?: (item: CommandItem, active: boolean) => ReactNode
  className?: string
}

function matches(event: KeyboardEvent, chord: string) {
  const keys = chord.toLowerCase().split('+').map(token => token.trim())
  const key = keys.pop()
  if (!key || key !== event.key.toLowerCase() || !keys.length) return false
  const mods = new Set(keys)
  if (mods.has('mod')) {
    if (event.metaKey === event.ctrlKey) return false
    mods.delete('mod')
    mods.add(event.metaKey ? 'meta' : 'ctrl')
  }
  return ['ctrl','meta','shift','alt'].every((key,i) =>
    mods.has(key) === [event.ctrlKey,event.metaKey,event.shiftKey,event.altKey][i]) &&
    keys.every(key => ['ctrl','meta','mod','shift','alt'].includes(key))
}

type Level = { id: string; query: string }
function CommandRoot({label, items, children, onSelect, onDismiss, className, placeholder = '搜索命令',
  empty = '无匹配命令', backLabel = '返回上一级', renderItem, footer}: CommandProps) {
  const [path, setPath] = useState<Level[]>([])
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<string>()
  const root = useId()
  const input = useRef<HTMLInputElement>(null)
  const active = useRef<HTMLDivElement>(null)
  let list = useMemo(() => items ?? readItems(children), [items,children])
  let title = label
  let depth = 0
  // Resolve the path against live data. Never execute a removed or disabled command.
  for (const level of path) {
    const next = list.find(item => item.id === level.id && !item.disabled)
    if (!next?.children?.length) break
    title = next.label
    list = next.children
    depth++
  }
  if (depth !== path.length) {
    setQuery(path[depth].query)
    setChosen(path[depth].id)
    setPath(path.slice(0,depth))
  }
  const groups = new Map<string, CommandItem[]>()
  const terms = query.normalize('NFKC').trim().toLowerCase().split(/\s+/)
  for (const item of list) {
    const key = item.group ?? ''
    const words = [key, item.label, ...(item.keywords ?? [])].join(' ').normalize('NFKC').toLowerCase()
    if (!terms.every(term => words.includes(term))) continue
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(item)
  }
  const available = [...groups.values()].flat().filter(item => !item.disabled)
  const selected = available.find(item => item.id === chosen) ?? available[0]
  const optionId = root + '-' + depth + '-' + available.indexOf(selected)
  useLayoutEffect(() => {
    // Scroll only the result list. scrollIntoView can scroll the host page too.
    const node = active.current
    if (!node) return
    const box = node.parentElement!.parentElement!
    const r = node.getBoundingClientRect(), frame = box.getBoundingClientRect()
    if (r.top < frame.top) box.scrollTop += r.top - frame.top
    else if (r.bottom > frame.bottom) box.scrollTop += r.bottom - frame.bottom
  }, [selected?.id, query, depth, items, children])

  function back() {
    const parent = path.at(-1)
    if (!parent) return
    setQuery(parent.query)
    setChosen(parent.id)
    setPath(path.slice(0,-1))
    input.current?.focus({preventScroll:true})
  }
  function run(item?: CommandItem) {
    if (!item || item.disabled) return
    if (!item.children?.length) return onSelect(item)
    setPath([...path, {id:item.id, query}])
    setQuery('')
    setChosen(undefined)
    input.current?.focus({preventScroll:true})
  }
  function handleKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    if (e.ctrlKey || e.metaKey || e.altKey) {
      const found = list.find(item => !item.disabled && item.shortcut && matches(e, item.shortcut))
      if (!found) return
      e.preventDefault()
      e.stopPropagation()
      if (!e.repeat) run(found)
      return
    }
    if (e.shiftKey) return
    const n = available.length
    if (e.key === 'Enter') {
      e.preventDefault()
      if (!e.repeat) run(selected)
    } else if (n && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || (!query && ['Home','End'].includes(e.key)))) {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      const index = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : (available.indexOf(selected) + n + step) % n
      setChosen(available[index].id)
    } else if (e.key === 'Backspace' && !query && path.length) {
      e.preventDefault()
      if (!e.repeat) back()
    } else if (e.key === 'Escape' && (query || path.length || onDismiss)) {
      e.stopPropagation()
      e.preventDefault()
      if (query) { setQuery(''); setChosen(undefined) }
      else if (path.length) back()
      else onDismiss?.()
    }
  }
  return <div className={classes('eu-command-palette',className)}>
    <div className="eu-command-search">
      {depth > 0 && <button type="button" onClick={back} aria-label={backLabel}><span aria-hidden="true">‹</span> {title}</button>}
      <input ref={input} role="combobox" aria-label={title} aria-autocomplete="list" autoComplete="off"
        aria-controls={root} aria-activedescendant={selected ? optionId : undefined} aria-expanded="true"
        value={query} placeholder={placeholder} onChange={e => { setQuery(e.currentTarget.value); setChosen(undefined) }}
        onKeyDown={handleKey}/>
    </div>
    <div role="listbox" id={root} aria-label={title} className="eu-command-results">
      {[...groups].map(([group, options]) => <div key={group} role={group ? 'group' : 'presentation'} aria-label={group || undefined}>
        {group && <div aria-hidden="true" className="eu-command-section">{group}</div>}
        {options.map(item => <div role="option" key={item.id} aria-label={item.label}
          aria-selected={item === selected} aria-disabled={item.disabled} ref={item === selected ? active : null}
          id={item === selected ? optionId : undefined}
          onMouseDown={e => e.preventDefault()} onClick={() => run(item)}>
          {renderItem ? renderItem(item, item === selected) : <>{item.icon}<span>{item.label}</span></>}
          {item.shortcut && <kbd>{item.shortcut}</kbd>}
          {!!item.children?.length && <span className="eu-command-more" aria-hidden="true">›</span>}
        </div>)}
      </div>)}
    </div>
    {!groups.size && <div role="status">{empty}</div>}
    {footer && <div className="eu-command-footer">{footer}</div>}
  </div>
}

export const Command = Object.assign(CommandRoot, { Group: CommandGroup, Item: CommandOption })
