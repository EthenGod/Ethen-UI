/** Same check silhouette, with the path ordered as one written stroke. */
export function ConfirmationGlyph({ size = 16, className = '', strokeWidth = 2 }: { size?: number; className?: string; strokeWidth?: number }) {
  return <svg className={'eu-icon eu-icon-check ' + className} data-eu-icon-feedback="confirm" aria-hidden="true" viewBox="0 0 24 24"
    width={size} height={size} fill="none" stroke="currentColor" strokeWidth={strokeWidth}
    strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 12 9 17 20 6" pathLength={1} />
  </svg>
}
