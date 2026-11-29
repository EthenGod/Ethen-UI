import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
mkdirSync('dist', { recursive: true })
for (const [input, output] of [['src/styles.css', 'dist/styles.css'], ['src/glass/glass.css', 'dist/glass.css']]) {
  const result = spawnSync(process.execPath, ['node_modules/@tailwindcss/cli/dist/index.mjs', '-i', input, '-o', output, '--minify'], { stdio: 'inherit' })
  if (result.status !== 0) process.exit(result.status ?? 1)
  writeFileSync(output + '.d.ts', '/** Precompiled stylesheet. Import once at the application boundary. */\nexport {};\n')
}
