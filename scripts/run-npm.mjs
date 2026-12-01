import { spawnSync } from 'node:child_process'

export function runNpm(args, options) {
  const cli = process.env.npm_execpath
  const result = cli
    ? spawnSync(process.execPath, [cli, ...args], options)
    : spawnSync('npm', args, options)

  if (result.error) throw result.error
  if (result.status !== 0) {
    process.stderr.write(result.stdout ?? '')
    process.stderr.write(result.stderr ?? '')
    throw new Error(`npm ${args[0]} failed (${result.status ?? result.signal})`)
  }
  return result.stdout
}
