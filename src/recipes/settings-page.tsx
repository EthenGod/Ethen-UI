'use client'

import { useId, type FormEvent, type ReactNode } from 'react'
import { Save } from 'lucide-react'
import { ConfirmationGlyph } from '../components/confirmation-glyph.js'
import { Button, Notice, PageHeader, Spinner, StatusBadge } from '../components/index.js'
import { cn } from '../lib/cn.js'

export interface SettingsPageProps {
  title: string
  description?: string
  children: ReactNode
  dirty: boolean
  pending: boolean
  onSave: (event: FormEvent<HTMLFormElement>) => void
  onReset: () => void
  saveError?: string
  savedMessage?: string
  saveLabel?: string
  className?: string
}

/** The caller owns values, validation, requests and request failures. */
export function SettingsPage({ title, description, children, dirty, pending, onSave, onReset, saveError, savedMessage, saveLabel = '保存设置', className }: SettingsPageProps) {
  const statusId = useId()
  const state = pending ? 'pending' : saveError ? 'error' : dirty ? 'dirty' : 'saved'
  const status = { pending: ['info', '正在保存'], error: ['danger', '保存失败'], dirty: ['warning', '有未保存更改'], saved: ['success', '已同步'] } as const
  const [tone, label] = status[state]
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (dirty && !pending) onSave(event)
  }

  return (
    <section className={cn('eu-settings-page', className)}>
      <PageHeader title={title} description={description} actions={<StatusBadge tone={tone}>{label}</StatusBadge>} />
      <form className="eu-settings-form" onSubmit={submit} aria-busy={pending} aria-describedby={statusId}>
        <div className="eu-settings-sections">{children}</div>
        <footer className="eu-settings-footer">
          <p id={statusId} className="eu-settings-status" role="status">
            {pending ? '正在保存更改…' : saveError ? '请检查更改后重试' : dirty ? '更改后记得保存' : <><ConfirmationGlyph size={15} />所有更改已保存</>}
          </p>
          <div className="eu-settings-actions">
            <Button type="button" variant="tertiary" isDisabled={!dirty || pending} onPress={onReset}>重置</Button>
            <Button type="submit" isDisabled={!dirty && !pending} isPending={pending}>
              {pending ? <Spinner size="sm" color="current" aria-hidden="true" /> : <Save data-eu-icon-action="save" size={16} aria-hidden="true" />}
              {pending ? '保存中…' : saveLabel}
            </Button>
          </div>
        </footer>
        {state === 'error' && <Notice tone="danger" title="保存失败">{saveError}</Notice>}
        {state === 'saved' && savedMessage && <Notice tone="success" title={savedMessage} />}
      </form>
    </section>
  )
}
