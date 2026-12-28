'use client'
import type { ComponentPropsWithRef, ReactNode } from 'react'
import { classes } from './state.js'

export interface ItemProps extends Omit<ComponentPropsWithRef<'div'>, 'title'> {
  title: ReactNode
  media?: ReactNode
  description?: ReactNode
  actions?: ReactNode
}
export function Item({title, media, description, actions, children, className, ...attrs}: ItemProps) {
  return <div {...attrs} className={classes('eu-item',className)}>
    {media != null && <div className="eu-item-media">{media}</div>}
    <div className="eu-item-body">
      <div className="eu-item-title">{title}</div>
      {description != null && <div className="eu-item-description">{description}</div>}
      {children}
    </div>
    {actions != null && <div className="eu-item-actions">{actions}</div>}
  </div>
}

export type TypographyProps = ComponentPropsWithRef<'article'> & { reading?: boolean }
/** Accept semantic HTML / rendered Markdown as children. Never parse an HTML string. */
export function Typography({reading, className, ...attrs}: TypographyProps) {
  return <article data-eu-selectable="" {...attrs} data-reading={reading || undefined}
    className={classes('eu-prose',className)} />
}

export interface TableProps extends ComponentPropsWithRef<'table'> {
  frameClassName?: string
}
function Root({frameClassName, children, className, ...attrs}: TableProps) {
  return <div className={classes('eu-table-frame',frameClassName)}>
    <table {...attrs} className={classes('eu-data-table','eu-basic-table',className)}>{children}</table>
  </div>
}
// Native slots forward refs and all table attributes including scope, headers,
// rowspan and colSpan. Sorting and selection remain opt-in via DataTable.
export const Table = Object.assign(Root, {
  Caption: 'caption', Header: 'thead', Body: 'tbody', Footer: 'tfoot',
  Row: 'tr', Head: 'th', Cell: 'td', ColGroup: 'colgroup', Col: 'col',
} as const)
