import './icon-motion.css'

/** Same check silhouette, with the path ordered as one written stroke. */
export function SuccessIcon({ size = 16 }: { size?: number }) {
  return <svg className="lucide lucide-check eu-show-icon-success" aria-hidden="true" viewBox="0 0 24 24"
    width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 12 9 17 20 6" pathLength={1} />
  </svg>
}
