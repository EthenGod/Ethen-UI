'use client'

import { Button } from './button.js'
import { ToastHost, type ToastProviderProps, type ToastButtonProps } from './toast-host.js'

function Control(props: ToastButtonProps) {
  return <Button variant="ghost" size="sm" isIconOnly={!!props['aria-label']} {...props} />
}

export function ToastProvider(props: ToastProviderProps) {
  return <ToastHost {...props} Control={Control} />
}
