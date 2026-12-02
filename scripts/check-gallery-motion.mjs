import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const [url = 'http://127.0.0.1:4184/', checkout = '.'] = process.argv.slice(2)
// Run one browser suite at a time so the frame probes measure this preview.
const suites = [
  ['design-motion-coverage.mjs', url, 'after', checkout],
  ['design-motion-shell.mjs', url],
  ['check-preview-recovery.mjs', url],
  ['motion-default-check.mjs', url, 'after'],
  ['motion-glass-check.mjs', url, 'after'],
  ['motion-samples-check.mjs', url, 'after'],
  ['check-settings-cover-motion.mjs', url, 'artifacts/motion-audit/settings-cover'],
  ['motion-recipes-check.mjs', 'after', url],
  ['design-user-journey.mjs', url, 'chrome', 'artifacts/motion-audit/entries'],
]
for (const [script, ...args] of suites) {
  execFileSync(process.execPath, [fileURLToPath(new URL(script, import.meta.url)), ...args], {
    stdio: 'inherit', windowsHide: true,
  })
}
