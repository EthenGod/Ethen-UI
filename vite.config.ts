import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { previewBuildRecord } from './scripts/preview-build-record.mjs'
import { dependencyLicensesFile, previewNotices } from './scripts/preview-notices.mjs'
export default defineConfig({
  plugins: [react(), tailwindcss(), previewBuildRecord(), previewNotices()],
  base: './',
  server: { host: '0.0.0.0', port: 4173 },
  build: { outDir: 'out', license: { fileName: dependencyLicensesFile }, emptyOutDir: false, sourcemap: false },
})
