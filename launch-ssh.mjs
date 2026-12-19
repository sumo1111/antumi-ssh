import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { backendToStart, runningCore } from '../antumi-host/packages/protocol/src/node/index.ts'
import { connectRpc, coreUrl } from '../antumi-host/packages/protocol/src/index.ts'
import pkg from '../antumi-host/packages/desktop/package.json' with { type: 'json' }

const home = join(homedir(), '.antumi-ssh')
const packages = resolve(import.meta.dirname, '../antumi-host/packages')
process.env.ANTUMI_HOME = home
delete process.env.ELECTRON_RUN_AS_NODE
async function start(exe, args, cwd) {
  const child = spawn(exe, args, { cwd, detached: true, windowsHide: true, stdio: 'ignore' })
  await once(child, 'spawn')
  child.unref()
}

async function launch() {
  for (const name of await backendToStart(pkg.version, home)) {
    await start(process.execPath, ['--import', 'tsx', 'src/main.ts'], join(packages, name))
  }
  let endpoint = await runningCore(home)
  for (let attempt = 0; !endpoint && attempt < 90; attempt++) {
    await delay(500)
    endpoint = await runningCore(home)
  }
  if (!endpoint) throw new Error('Antumi SSH backend did not start')
  const rpc = await connectRpc(coreUrl(endpoint))
  try {
    const id = 'local.ssh'
    const plugin = (await rpc.call('plugins.list', {})).find(item => item.id === id)
    if (plugin?.enabled) {
      const page = 'desk'
      const files = await rpc.call('plugins.pageFiles', { id, page })
      const { result } = await rpc.call('plugins.pageCall', { id, page, method: 'list', params: {} })
      if (!Array.isArray(result) || files.entry !== 'index.html') throw new Error('SSH page check failed')
      console.log(`SSH ${plugin.version} enabled; page ready; core PID ${endpoint.pid}`)
    } else if (process.argv.includes('--check')) throw new Error('SSH plugin not enabled')
  } finally { rpc.close() }
  if (process.argv.includes('--check')) return
  const desktop = join(packages, 'desktop')
  await start(join(desktop, 'node_modules/electron/dist/electron.exe'), [`--user-data-dir=${join(home, 'desktop')}`, '.'], desktop)
}

launch().catch(error => {
  console.error('Antumi SSH startup failed:', error.code ?? error.reason ?? 'Check the independent backend and plugin.')
  process.exitCode = 1
})
