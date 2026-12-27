'use client'

import { ToastHost, type ToastProviderProps, type ToastButtonProps } from '../components/toast-host.js'
import { GlassButton } from './controls.js'
import { GlassSurface } from './glass.js'

function Control(props: ToastButtonProps) {
  return <GlassButton variant="ghost" size={props['aria-label'] ? 'icon' : 'small'} {...props} />
}

const surface = <GlassSurface className="eu-toast-surface" aria-hidden="true" data-eu-glass-static="" />

export function GlassToastProvider(props: ToastProviderProps) {
  return <ToastHost {...props} Control={Control} surface={surface} />
}
