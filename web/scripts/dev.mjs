import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { startLocalRelay } from './local-relay.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const relay = startLocalRelay(Number(process.env.CITADEL_RELAY_PORT ?? 8788))
const nextCli = fileURLToPath(new URL('../node_modules/next/dist/bin/next', import.meta.url))
const next = spawn(process.execPath, [nextCli, 'dev'], {
  cwd: root,
  stdio: 'inherit',
  env: process.env,
})

let stopping = false
function stop(signal) {
  if (stopping) return
  stopping = true
  relay.close()
  if (next.exitCode === null) next.kill(signal)
}

process.on('SIGINT', () => stop('SIGINT'))
process.on('SIGTERM', () => stop('SIGTERM'))
next.on('exit', (code, signal) => {
  relay.close()
  process.exitCode = code ?? (signal ? 1 : 0)
})
