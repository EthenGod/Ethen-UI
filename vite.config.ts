import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { previewBuildRecord } from './scripts/preview-build-record.mjs'
import { dependencyLicensesFile, previewNotices } from './scripts/preview-notices.mjs'
export default defineConfig({
  plugins: [react(), tailwindcss(), previewBuildRecord(), previewNotices()],
  base: './',
  // The standalone gallery owns the entire tree. Library consumers must
  // share the host's Group context, so never alias this in vite.lib.config.
  resolve: { alias: { 'react-resizable-panels': fileURLToPath(new URL('./src/vendor/panels/index.js', import.meta.url)) } },
  server: { host: '0.0.0.0', port: 4173 },
  build: { outDir: 'out', license: { fileName: dependencyLicensesFile }, emptyOutDir: false, sourcemap: false },
})
