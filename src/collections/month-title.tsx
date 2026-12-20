import { Component, createRef } from 'react'
import { localPixels } from './date-space.js'
import { revealTiming } from './month-reveal.js'

type Departure = { year: DOMRect; interrupted: boolean }

type Props = { parts: Intl.DateTimeFormatPart[]; title: string; choosing: boolean; reduced: boolean }

const monthOf = (props: Props) => props.parts.find(part => part.type === 'month')?.value

// A month with a longer name can move an unchanged year or wrap it to
// another line. Capture its painted position before React replaces the text.
export class MonthTitle extends Component<Props, {}, Departure | null> {
  private title = createRef<HTMLSpanElement>()
  private moves: Animation[] = []

  getSnapshotBeforeUpdate(previous: Props): Departure | null {
    const { title, reduced, choosing } = this.props
    if (reduced || (previous.choosing === choosing && previous.title === title)) return null
    const year = this.title.current?.querySelector('[data-part=year]')
    if (!year?.animate) return null
    return {
      year: year.getBoundingClientRect(),
      interrupted: choosing !== previous.choosing && !!year.closest('.eu-calendar')?.querySelector('.eu-month-edge'),
    }
  }

  componentDidUpdate(previous: Props, _state: unknown, source?: Departure | null) {
    const { title, reduced, choosing } = this.props
    if (title === previous.title && reduced === previous.reduced && choosing === previous.choosing) return
    this.stop()
    const bar = this.title.current
    const year = source && bar?.querySelector<HTMLElement>('[data-part=year]')
    if (!bar || !source?.year.width || !year) return
    const before = source.year
    const after = year.getBoundingClientRect()
    if (!after.width) return
    const unit = localPixels(year, after)
    const x = (before.left - after.left + (before.width - after.width) / 2) * unit.x
    const y = (before.top - after.top + (before.height - after.height) / 2) * unit.y
    if (Math.abs(x) < .1 && Math.abs(y) < .1) return
    const level = choosing !== previous.choosing
    // One owner for the year during both navigation and a level change.
    // Replacing a month mid-reveal must never stack two transforms.
    const timing = level ? revealTiming(source.interrupted) : { duration: 185, easing: 'cubic-bezier(.16,.72,.25,1)' }
    for (const part of bar.querySelectorAll<HTMLElement>('[data-part]')) {
      if (!part.textContent?.trim()) continue
      if (part.dataset.part !== 'month') {
        this.moves.push(part.animate([
          { transform: `translate(${x}px,${y}px)` }, { transform: 'translate(0,0)' },
        ], timing))
      } else if (!level && monthOf(previous) !== monthOf(this.props)) {
        // Give a longer label room to appear while the year clears its path.
        const box = part.getBoundingClientRect()
        if (box.left < before.right && box.right > before.left && box.top < before.bottom && box.bottom > before.top) {
          this.moves.push(part.animate([{ opacity: 0 }, { opacity: 1 }], { delay: 42, duration: 120, fill: 'backwards' }))
        }
      }
    }
  }

  private stop() {
    for (const move of this.moves) move.cancel()
    this.moves = []
  }

  componentWillUnmount() {
    this.stop()
  }

  render() {
    return <span ref={this.title}>{this.props.parts.map(({ type, value }, i, parts) => {
      // Keep the localized month suffix with its number during the lift.
      if (type === 'literal' && value.trim() && parts[i - 1]?.type === 'month') return null
      const after = parts[i + 1]
      const suffix = type === 'month' && after?.type === 'literal' && after.value.trim() ? after.value : ''
      return <span key={i} data-part={type}><span key={value}>{value}{suffix}</span></span>
    })}</span>
  }
}
