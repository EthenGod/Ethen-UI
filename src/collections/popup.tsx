'use client'

import { Popover, type PopoverProps } from 'react-aria-components/Popover'
import { useOverlayInput, OverlayScrollLock } from '../lib/overlay-input.js'
import { usePortalReady } from '../lib/portal-host.js'

export function CollectionPopup({ children, ...props }: Omit<PopoverProps, 'children'> & { children: React.ReactNode | ((exiting: boolean) => React.ReactNode) }) {
  const ref = useOverlayInput<HTMLDivElement>()
  if (!usePortalReady()) return null
  return <Popover placement="bottom start" offset={6} containerPadding={10} {...props} ref={ref}
    className="eu-collection-popup">
    {({ isExiting }) => <>
      <OverlayScrollLock />
      {typeof children === 'function' ? children(isExiting) : children}
    </>}
  </Popover>
}
