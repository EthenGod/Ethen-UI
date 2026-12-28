import type { ReactElement } from 'react'
import { Bell } from '../../src/vendor/icons/index.js'

// The catalog and the standalone review use the same 18px drawings. Each
// moving part is independent of its frame and uses the same 24-unit grid.
function glyph(action: string, ...parts: ReactElement[]) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-eu-icon-action={action}>{parts}</svg>
}

const card = glyph('stack',
  <rect key="card" x="3" y="4" width="18" height="16" rx="3" />,
  <path key="title" d="M7 9h7" />, <path key="body" d="M7 14h10" />)
const dialog = glyph('window',
  <g key="dialog">
    <rect x="2" y="4" width="20" height="16" rx="3" />
    <path d="M6.5 9h7" />
    <path d="M14 15h3.5" strokeWidth="3" />
  </g>)

export const repositoryIcon = glyph('repository',
  <path key="folder" d="M2 18V6a2 2 0 0 1 2-2h5l2.5 2.5H20a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z" />,
  <path key="code" d="m10 11-2.5 2.5L10 16m4-5 2.5 2.5L14 16" />)

export const componentIcons: Record<string, ReactElement> = {
  notes: glyph('notes',
    <rect key="field" x="3" y="3" width="18" height="18" rx="3" />,
    <path key="lines" d="M7 8h10M7 12h8M7 16h4" />),
  toast: glyph('toast',
    <path key="line" d="M7 5h10" />,
    <g key="message"><rect x="2" y="10" width="20" height="10" rx="3" /><path d="m5.5 15 1.5 1.5 3-3M13 15h5" /></g>),
  scroll: glyph('scroll',
    <path key="content" d="M4 5h9M4 12h9M4 19h6M19 3v18" />,
    <rect key="thumb" x="17.5" y="5" width="3" height="7" rx="1.5" fill="currentColor" stroke="none" />),
  buttons: glyph('point',
    <path key="button" d="M8 15H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v4" />,
    <path key="cursor" d="m12 11 9 4-4.5 1.5L15 21z" fill="currentColor" strokeWidth="1.5" />),
  fields: glyph('caret',
    <rect key="input" x="2" y="5" width="20" height="14" rx="3" />,
    <path key="caret" d="M6 9h3M7.5 9v6M6 15h3" strokeWidth="1.7" />),
  selection: glyph('check',
    <rect key="box" x="3" y="3" width="18" height="18" rx="5" />,
    <path key="check" d="m7.5 12 3 3 6-6" />),
  switch: glyph('toggle',
    <rect key="track" x="2" y="5.5" width="20" height="13" rx="6.5" />,
    <circle key="thumb" cx="8.5" cy="12" r="3.25" fill="currentColor" stroke="none" />),
  select: glyph('picker',
    <rect key="box" x="2" y="5" width="20" height="14" rx="3" />,
    <path key="chevron" d="m8.5 10 3.5 4 3.5-4" />),
  tabs: glyph('tab',
    <rect key="page" x="2" y="9" width="20" height="11" rx="2" />,
    <path key="labels" d="M4 5.5h5m6 0h5" />,
    <rect key="active" x="2" y="3.5" width="9" height="6.5" rx="2" stroke="none" fill="currentColor" />),
  segmented: glyph('page',
    <rect key="group" x="2" y="5" width="20" height="14" rx="4" />,
    <rect key="selection" x="5" y="8" width="6" height="8" rx="1.5" fill="currentColor" stroke="none" />),
  slider: glyph('tune',
    <path key="rail" d="M2 12h20" />,
    <circle key="thumb" cx="9" cy="12" r="4" fill="currentColor" stroke="none" />),
  card, surface: card,
  popover: glyph('popover',
    <path key="anchor" d="M9 21h6" />,
    <path key="panel" d="M5 4h14a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-4l-3 3-3-3H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />),
  tooltip: glyph('tip',
    <path key="bubble" d="M21 10a9 8 0 0 1-9 8H9l-5 3 1.5-5.5A9 8 0 1 1 21 10Z" />,
    <path key="info" d="M12 7h.01M12 11v3" />),
  modal: dialog, dialog,
  sheet: glyph('drawer',
    <rect key="frame" x="2" y="4" width="20" height="16" rx="3" />,
    <rect key="sheet" x="14" y="7" width="5" height="10" rx="1.25" fill="currentColor" stroke="none" />),
  feedback: <Bell size={18} aria-hidden="true" data-eu-icon-action="bell" />,
  accordion: glyph('rows',
    <path key="rows" d="M11 6h10M11 12h10M11 18h7" />,
    <path key="chevron" d="m3 9 3 3-3 3" />),
  resizable: glyph('divide',
    <rect key="frame" x="1.5" y="4" width="21" height="16" rx="3" />,
    <path key="divider" d="M10.5 4v16" strokeWidth="1.65" />,
    <path key="grip" d="M10.5 9.5v5" strokeWidth="4" />),
  menu: glyph('commands',
    <rect key="menu" x="3" y="3" width="18" height="18" rx="4" />,
    <path key="lines" d="M7 8h9M7 16h6" />,
    <path key="item" d="M7 12h7" strokeWidth="2.6" />),
  table: glyph('records',
    <rect key="table" x="2" y="4" width="20" height="16" rx="3" />,
    <path key="columns" d="M2 9h20M10 9v11" />,
    <path key="row" d="M2 14.5h20" />),
  dates: glyph('month',
    <rect key="leaf" x="3" y="5" width="18" height="16" rx="3" />,
    <path key="binding" d="M8 3v4M16 3v4M3 10h18" />,
    <rect key="day" x="7" y="13" width="4" height="4" rx="1" fill="currentColor" stroke="none" />),
  navigation: glyph('pages',
    <path key="back" d="m6 8-4 4 4 4" />,
    <rect key="page" x="9" y="6" width="6" height="12" rx="2" />,
    <path key="next" d="m18 8 4 4-4 4" />),
  skeleton: glyph('skeleton',
    <circle key="avatar" cx="5.5" cy="9" r="3.5" fill="currentColor" stroke="none" />,
    <path key="title" d="M13 9h8" strokeWidth="3" />,
    <path key="line" d="M4 17h12" strokeWidth="3" opacity=".55" />),
}
