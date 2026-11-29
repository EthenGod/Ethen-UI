'use client'

import { useState } from 'react'
import { Field, Panel, Theme, ToggleField } from '@ethengod/ui'
import { SettingsPage } from '@ethengod/ui/recipes'
import '@ethengod/ui/styles.css'

export type Preferences = { name: string; notifications: boolean }
export interface SettingsStarterProps { initialValues: Preferences; save: (values: Preferences) => Promise<void> }

/** Connect save to the application's real request. Failed saves preserve the user's draft. */
export function SettingsStarter({ initialValues, save }: SettingsStarterProps) {
  const [saved, setSaved] = useState(initialValues)
  const [draft, setDraft] = useState(initialValues)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [savedMessage, setSavedMessage] = useState('')
  const dirty = draft.name !== saved.name || draft.notifications !== saved.notifications
  const submit = async () => {
    if (pending || !dirty || !draft.name.trim()) return
    const submitted = { ...draft, name: draft.name.trim() }
    setPending(true); setError(''); setSavedMessage('')
    try { await save(submitted); setSaved(submitted); setDraft(submitted); setSavedMessage('设置已保存') }
    catch (cause) { setError(cause instanceof Error ? cause.message : '保存失败，请重试。') }
    finally { setPending(false) }
  }
  return <Theme>
    <SettingsPage title="偏好设置" dirty={dirty} pending={pending} saveError={error} savedMessage={savedMessage} onSave={() => { void submit() }} onReset={() => { setDraft(saved); setError(''); setSavedMessage('') }}>
      <Panel title="基本设置">
        <Field label="显示名称" name="name" value={draft.name} onValueChange={name => { setDraft(current => ({ ...current, name })); setSavedMessage('') }} isRequired isDisabled={pending} error={!draft.name.trim() ? '请输入显示名称' : undefined} />
        <ToggleField label="启用通知" name="notifications" isSelected={draft.notifications} onChange={notifications => { setDraft(current => ({ ...current, notifications })); setSavedMessage('') }} isDisabled={pending} />
      </Panel>
    </SettingsPage>
  </Theme>
}
