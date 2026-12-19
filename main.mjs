import { runPlugin } from '@antumi/plugin-sdk'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import manifest from './manifest.json' with { type: 'json' }

const forward = ['probe', 'open', 'read', 'write', 'close', 'files', 'upload', 'grant', 'revoke']
const desk = Object.fromEntries(forward.map(method => [method, (params, { host }) => host.call(`ssh.${method}`, params)]))
desk.download = async ({ id, path }, { host, dataDir }) => {
  const { data } = await host.call('ssh.download', { id, path })
  const name = path.split('/').pop().replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80)
  const directory = join(dataDir, 'downloads')
  await mkdir(directory, { recursive: true, mode: 0o700 })
  const saved = join(directory, `${randomUUID()}-${name}`)
  await writeFile(saved, Buffer.from(data, 'base64'), { flag: 'wx', mode: 0o600 })
  return { saved }
}
desk.chats = async (_, { host }) => {
  const { conversations } = await host.call('conversations.list', { limit: 50 })
  return conversations.filter(chat => !chat.routineId).map(({ id, title, agent }) => ({ id, title, agent }))
}
desk.list = async (_, { host }) => (await host.call('storage.get', { key: 'profiles' })).value ?? []
desk.save = async ({ profiles }, { host }) => {
  const value = profiles.map(({ label, group, host, port, username, fingerprint }) => ({ label, group, host, port, username, fingerprint }))
  return host.call('storage.set', { key: 'profiles', value })
}
runPlugin({ manifest, pages: { desk } })
