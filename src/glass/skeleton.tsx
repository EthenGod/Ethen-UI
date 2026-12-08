import type { ComponentPropsWithoutRef } from 'react'
import { cn } from '../lib/cn.js'

export type GlassSkeletonProps = Pick<ComponentPropsWithoutRef<'div'>, 'className' | 'style'> & {
  animationType?: 'shimmer' | 'none'
}

export function GlassSkeleton({ className, animationType = 'shimmer', ...props }: GlassSkeletonProps) {
  return <div {...props} className={className ? cn('eu-glass-skeleton', className) : 'eu-glass-skeleton'}
    data-shimmer={animationType === 'shimmer' || undefined} aria-hidden="true" />
}
