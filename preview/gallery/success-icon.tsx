import { ConfirmationGlyph } from '../../src/components/confirmation-glyph.js'

export function SuccessIcon({ size = 16 }: { size?: number }) {
  return <ConfirmationGlyph className="eu-show-icon-success" size={size} />
}
