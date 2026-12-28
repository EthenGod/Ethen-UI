import type { ComponentPropsWithRef, ReactNode } from 'react'

/** Original 24-unit line drawings. Separate paths are the moving parts of
 * the glyph. Keep each factory call pure so a single field ships only its icons. */
type Props = ComponentPropsWithRef<'svg'> & {size?: number | string; absoluteStrokeWidth?: boolean}
export type Glyph = (props: Props) => ReactNode
function icon(name: string, draw: () => ReactNode) {
  function Glyph({size = 24, absoluteStrokeWidth, strokeWidth = 1.85, className, children, ...props}: Props) {
    const decorative = !props['aria-label'] && !props['aria-labelledby'] && props.role !== 'img'
    return <svg viewBox="0 0 24 24" width={size} height={size} stroke="currentColor" fill="none"
      strokeWidth={absoluteStrokeWidth && Number(size) > 0 && Number.isFinite(Number(strokeWidth))
        ? Number(strokeWidth) * 24 / Number(size) : strokeWidth} strokeLinecap="round" strokeLinejoin="round" focusable="false"
      aria-hidden={decorative || undefined} className={['eu-icon','eu-icon-' + name,className].filter(Boolean).join(' ')}
      {...props}>{draw()}{children}</svg>
  }
  Glyph.displayName = 'EthenGlyph(' + name + ')'
  return Glyph
}

export const Plus = /* @__PURE__ */ icon('plus', () => <path d="M4.5 12h15M12 4.5v15"/>)
export const X = /* @__PURE__ */ icon('close', () => <path d="M5.8 5.8l12.4 12.4m0-12.4L5.8 18.2"/>)
export const Menu = /* @__PURE__ */ icon('menu', () => <><path d="M3.5 5.5h17"/><path d="M3.5 12H18"/><path d="M3.5 18.5h17"/></>)
export const ChevronLeft = /* @__PURE__ */ icon('chevron-left', () => <path d="M14.8 5.7L8.5 12l6.3 6.3"/>)
export const ChevronRight = /* @__PURE__ */ icon('chevron-right', () => <path d="M9.2 5.7l6.3 6.3-6.3 6.3"/>)
export const ChevronDown = /* @__PURE__ */ icon('chevron-down', () => <path d="M5.7 9.2l6.3 6.3 6.3-6.3"/>)
export const ArrowUpRight = /* @__PURE__ */ icon('arrow-up-right', () => <path d="M5.5 18.5L18 6M7.5 6H18v10.5"/>)
export const ArrowLeft = /* @__PURE__ */ icon('arrow-left', () => <path d="M20.5 12h-17l6.8-6.8M3.5 12l6.8 6.8"/>)
export const ArrowRight = /* @__PURE__ */ icon('arrow-right', () => <path d="M3.5 12h17l-6.8-6.8M20.5 12l-6.8 6.8"/>)
export const MoveHorizontal = /* @__PURE__ */ icon('move-horizontal', () => <path d="M7.5 7l-5 5 5 5M17 7l5 5-5 5M3 12h18"/>)
export const MoveVertical = /* @__PURE__ */ icon('move-vertical', () => <path d="M7 7.5l5-5 5 5M7 17l5 5 5-5M12 3v18"/>)
export const MoveDiagonal2 = /* @__PURE__ */ icon('move-diagonal', () => <path d="M4.4 11V4.4H11M13 19.6h6.6V13M4.8 4.8l14.4 14.4"/>)
export const Maximize2 = /* @__PURE__ */ icon('maximize-2', () => <><path d="M13.4 4.4h6.2v6.2"/><path d="M19.3 4.7l-5.9 5.9"/><path d="M4.4 13.4v6.2h6.2"/><path d="M4.7 19.3l5.9-5.9"/></>)
export const PanelRightOpen = /* @__PURE__ */ icon('panel-right-open', () => <><rect x="2.8" y="3.8" width="18.4" height="16.4" rx="3"/><path d="M15.8 4.2v15.6M10.7 8.5L7.2 12l3.5 3.5"/></>)
export const Code2 = /* @__PURE__ */ icon('code', () => <><path d="M16.9 7.6l4.8 4.4-4.8 4.4"/><path d="M7.1 7.6L2.3 12l4.8 4.4"/><path d="M14.1 4l-4.2 16"/></>)
export const Copy = /* @__PURE__ */ icon('copy', () => <><path d="M5 16H4a2 2 0 0 1-2-2V5a2.5 2.5 0 0 1 2.5-2.5h9A2.5 2.5 0 0 1 16 5"/><rect x="7.5" y="7.6" width="14" height="14" rx="3"/></>)
export const Download = /* @__PURE__ */ icon('download', () => <><path d="M12 2.7v12.1"/><path d="M3.4 15.9v2.2c0 1.6.9 2.5 2.6 2.5h12c1.7 0 2.6-.9 2.6-2.5v-2.2"/><path d="M7.5 10.7l4.5 4.5 4.5-4.5"/></>)
export const Save = /* @__PURE__ */ icon('save', () => <><path d="M5.4 2.7h10.5l5.4 5.5v10.4q0 2.7-2.7 2.7H5.4q-2.7 0-2.7-2.7V5.4q0-2.7 2.7-2.7Z"/><path d="M7 21v-5.8q0-1.5 1.5-1.5h7q1.5 0 1.5 1.5V21"/><path d="M7.6 3v4.1h6.5V3"/></>)
export const RotateCcw = /* @__PURE__ */ icon('reset', () => <><path d="M3.1 4.6v5h5"/><path d="M3.6 9.3a8.7 8.7 0 1 1 .1 6.2"/></>)
export const History = /* @__PURE__ */ icon('history', () => <path d="M2.6 4.7v5h5M3.3 9.3A9 9 0 1 1 4 16M12 7.4v5l3.4 2.2"/>)
export const LoaderCircle = /* @__PURE__ */ icon('loader-circle', () => <path d="M20.9 12.1a8.9 8.9 0 1 1-8.8-9" strokeWidth="2.4"/>)
const lens = () => <><circle cx="10.6" cy="10.6" r="7.7"/><path d="M16.4 16.4l4.8 4.8"/></>
export const Search = /* @__PURE__ */ icon('search', lens)
export const SearchX = /* @__PURE__ */ icon('search-empty', () => <><path d="M8.2 8.2l4.8 4.8"/><path d="M13 8.2L8.2 13"/>{lens()}</>)
const circle = () => <circle cx="12" cy="12" r="9.4"/>
export const CircleCheck = /* @__PURE__ */ icon('success', () => <>{circle()}<path d="M16.15 9.5l-5.65 5.6-2.7-2.6"/></>)
export const CircleGauge = /* @__PURE__ */ icon('gauge', () => <>{circle()}<path d="M11.7 13.6l4.9-5M6.6 13.4a5.7 5.7 0 0 1 4.9-6.9"/></>)
export const CircleAlert = /* @__PURE__ */ icon('error', () => <>{circle()}<path d="M12 7.4v5.3"/><path d="M12 16.3v.2"/></>)
export const TriangleAlert = /* @__PURE__ */ icon('warning', () => <><path d="M10.2 4.3q1.8-3.1 3.6 0l8.1 14q1.1 2.1-1.4 2.1h-17q-2.5 0-1.4-2.1Z"/><path d="M12 9v4.3"/><path d="M12 16.5v.2"/></>)
export const Info = /* @__PURE__ */ icon('info', () => <>{circle()}<path d="M11.8 7.4v.2M10.4 11h1.8v5.3m-1.8 0h3.4"/></>)
export const Heart = /* @__PURE__ */ icon('heart', () => <path d="M12 20.8C7.8 17.6 2.3 13.5 2.3 8.9 2.3 3 9 1.5 12 6.3c3-4.8 9.7-3.3 9.7 2.6 0 4.6-5.5 8.7-9.7 11.9Z"/>)
const star = () => <path d="M12 2.2l3.1 6.3 7 1-5.1 4.9 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5.1-4.9 7-1Z" strokeLinejoin="round"/>
const slash = () => <path d="M2.7 2.7l18.6 18.6"/>
export const Star = /* @__PURE__ */ icon('star',star)
export const StarOff = /* @__PURE__ */ icon('star-off', () => <>{star()}{slash()}</>)
const pin = () => <path d="M12.8 2.3l8.9 8.9-3.6.1-4.2 4.6.3 4.3L4 10l4.2.2 4.5-4.1ZM9 15l-6.6 6.6"/>
export const Pin = /* @__PURE__ */ icon('pin',pin)
export const PinOff = /* @__PURE__ */ icon('pin-off', () => <>{pin()}{slash()}</>)
export const Play = /* @__PURE__ */ icon('play', () => <path d="M6.5 3.9Q6.5 2.2 8 3l13 8q1.4 1 0 2L8 21q-1.5.8-1.5-.9Z"/>)
export const BookOpen = /* @__PURE__ */ icon('book', () => <><path d="M12 6v14"/><path d="M12 6Q8.1 3 2.4 4.1v14Q8 17 12 20q4-3 9.6-1.9v-14Q15.9 3 12 6Z"/></>)
export const FileText = /* @__PURE__ */ icon('file', () => <><path d="M13.4 2.3H6.7q-2.4 0-2.4 2.4v14.6q0 2.4 2.4 2.4h10.6q2.4 0 2.4-2.4V8.6Z"/><path d="M13.1 2.9v4q0 2 2 2h4"/><path d="M8 13h8"/><path d="M8 17h5"/></>)
export const Folder = /* @__PURE__ */ icon('folder', () => <path d="M2.4 6.2q0-2.1 2.2-2.1h5l2.3 2.6h7.5q2.2 0 2.2 2.1v8.9q0 2.3-2.2 2.3H4.6q-2.2 0-2.2-2.3Zm.3 3.4h18.5"/>)
export const Inbox = /* @__PURE__ */ icon('inbox', () => <path d="M2.1 13.4l3.6-9.2h12.6l3.6 9.2v4.3q0 2.5-2.5 2.5H4.6q-2.5 0-2.5-2.5Zm.2 0h5.9q.7 3 3.8 3t3.8-3h5.9"/>)
export const Image = /* @__PURE__ */ icon('photo', () => <><rect x="2.5" y="3.6" width="19" height="16.8" rx="3"/><circle cx="8" cy="9" r="1.5"/><path d="M3 18l4-4 3 3 6.3-6.4 5 5"/></>)
export const CalendarDays = /* @__PURE__ */ icon('calendar', () => <><rect x="3.2" y="4.6" width="17.6" height="16.5" rx="3"/><path d="M3.5 9.6h17M8 2.1v5M16 2.1v5M8 13.5h.3m3.4 0h.3m3.4 0h.3M8 17h.3m3.4 0h.3"/></>)
export const Bell = /* @__PURE__ */ icon('bell', () => <path d="M12 2v2M5.2 11a6.8 6.8 0 0 1 13.6 0c0 4.5 2.4 4.7 2.4 6.6H2.8c0-1.9 2.4-2.1 2.4-6.6Zm4.3 9.4q2.5 2.5 5 0"/>)
const layer = () => <path d="M2.4 7.2l9.6-5 9.6 5-9.6 5.1Z"/>
export const Layers2 = /* @__PURE__ */ icon('layers-2', () => <>{layer()}<path d="M2.4 14.5l9.6 5.3 9.6-5.3"/></>)
export const Layers = /* @__PURE__ */ icon('layers', () => <>{layer()}<path d="M2.4 12l9.6 5 9.6-5"/><path d="M2.4 16.8l9.6 5 9.6-5"/></>)
export const Wifi = /* @__PURE__ */ icon('wifi', () => <><circle cx="12" cy="19" r=".6"/><path d="M8.4 15.3a5.3 5.3 0 0 1 7.2 0"/><path d="M5.3 12a10 10 0 0 1 13.4 0"/><path d="M2.2 8.5a14.9 14.9 0 0 1 19.6 0"/></>)
export const Cloud = /* @__PURE__ */ icon('cloud', () => <path d="M7.9 19a6.8 6.8 0 1 1 6.6-8.9A4.7 4.7 0 1 1 17 19Z"/>)
export const CloudSync = /* @__PURE__ */ icon('cloud-sync', () => <path d="M6.7 18A6.9 6.9 0 1 1 15 9q4-1 6.2 1.5M11 15a5 5 0 0 1 9-1.3m0-2.6v3h-3M21 18a5 5 0 0 1-9 1.4m0 2.3v-3h3"/>)
const lock = () => <><rect x="4.1" y="10" width="15.8" height="11" rx="3"/><path d="M7.5 9.8v-3a4.5 4.5 0 0 1 9 0v3"/></>
export const Lock = /* @__PURE__ */ icon('lock',lock)
export const LockKeyhole = /* @__PURE__ */ icon('lock-keyhole', () => <>{lock()}<path d="M12 14v3"/></>)
const speaker = () => <path d="M2.2 9H6l5.7-5.5v17L6 15H2.2Z"/>
export const Volume2 = /* @__PURE__ */ icon('volume', () => <>{speaker()}<path d="M15.1 8.3a5.5 5.5 0 0 1 0 7.4"/><path d="M18.1 5a10 10 0 0 1 0 14"/></>)
export const VolumeX = /* @__PURE__ */ icon('volume-muted', () => <>{speaker()}<path d="M15.4 9l6 6m0-6-6 6"/></>)
export const Sun = /* @__PURE__ */ icon('sun', () => <><circle cx="12" cy="12" r="4.25"/><path d="M12 1.5V4m0 16v2.5M1.5 12H4m16 0h2.5M4.6 4.6l1.8 1.8m11.2 11.2 1.8 1.8M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8"/></>)
export const Moon = /* @__PURE__ */ icon('moon', () => <path d="M20.7 15.4A9.25 9.25 0 1 1 8.6 3.3a9 9 0 0 0 12.1 12.1Z"/>)
export const Droplets = /* @__PURE__ */ icon('droplets', () => <><path d="M7.1 2.1C5.5 5.2 2.8 7.7 2.8 10a4.3 4.3 0 0 0 8.6 0c0-2.3-2.7-4.8-4.3-7.9Z"/><path d="M14.3 6.1c1.8 2.9 6.9 7.4 6.9 10.2a6.5 6.5 0 0 1-12.3 2.3"/></>)
export const Sparkles = /* @__PURE__ */ icon('sparkles', () => <path d="M10 3Q9 12 1.9 13q7.1 1.2 8.1 9 1-7.8 8.1-9Q11 12 10 3ZM19 2v6m-3-3h6M4 3v4M2 5h4"/>)
export const Palette = /* @__PURE__ */ icon('palette', () => <><path d="M12 2.4C6.2 2.4 2 6.7 2 12c0 5.4 4.7 9.5 9.8 9.5 2.3 0 2.8-1.6 2.2-3-.6-1.7.1-3 1.9-3h1.8c6.7 0 5.3-13.1-5.7-13.1Z"/><circle cx="6.2" cy="11" r=".4"/><circle cx="9" cy="7.5" r=".4"/><circle cx="13.4" cy="7" r=".4"/><circle cx="17.8" cy="9.5" r=".4"/></>)
export const Mountain = /* @__PURE__ */ icon('mountain', () => <path d="M2 20L9 4l5.3 11 3.1-6 4.7 11ZM6.6 9.7l2.5 1.6 2.3-1.6"/>)
export const Waves = /* @__PURE__ */ icon('waves', () => <path d="M2.5 6q2.3-3 6.3 0T15 6q3.5-3 6.5 0M2.5 12q2.3-3 6.3 0T15 12q3.5-3 6.5 0M2.5 18q2.3-3 6.3 0T15 18q3.5-3 6.5 0"/>)
const eye = () => <><path d="M1.5 12q10.5-15 21 0-10.5 15-21 0Z"/><circle cx="12" cy="12" r="3"/></>
export const Eye = /* @__PURE__ */ icon('eye',eye)
export const EyeOff = /* @__PURE__ */ icon('eye-off', () => <>{eye()}{slash()}</>)
