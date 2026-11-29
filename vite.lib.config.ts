import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))
const dependencies = new Set([...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.peerDependencies ?? {}), 'react', 'react-dom', 'react-aria'])

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    lib: { entry: { index: 'src/index.ts', motion: 'src/motion/index.ts', glass: 'src/glass/index.ts', layout: 'src/layout/index.tsx', recipes: 'src/recipes/index.ts' }, formats: ['es'], fileName: (_format, name) => `${name}.js` },
    rolldownOptions: {
      external: id => [...dependencies].some(name => id === name || id.startsWith(name + '/')),
      output: { banner: "'use client';", chunkFileNames: 'chunks/[name]-[hash].js' }
    },
    sourcemap: true,
    minify: false
  }
})
