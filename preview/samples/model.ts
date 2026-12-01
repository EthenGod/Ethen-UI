export const formats = [
  { id: '3:2', label: '横幅 · 3:2', ratio: 3 / 2 },
  { id: '4:3', label: '标准 · 4:3', ratio: 4 / 3 },
  { id: '1:1', label: '方形 · 1:1', ratio: 1 },
] as const

export type ButtonState = 'ready' | 'disabled' | 'pending'

export interface CoverFormProps {
  title: string
  format: string
  buttonState: ButtonState
  onTitleChange: (title: string) => void
  onFormatChange: (format: string) => void
  onPreview: () => void
}
