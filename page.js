import { connect } from '@antumi/plugin-sdk/page'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import './page.css'

const byId = id => document.getElementById(id)
const status = text => { byId('status').textContent = text }
const field = id => byId(id).value.trim()
const report = error => {
  const alert = document.querySelector('dialog[open] [role=alert]')
  if (alert) alert.textContent = error.message
  else status(error.message)
}
const handle = work => event => {
  event.preventDefault()
  Promise.resolve().then(() => work(event)).catch(report)
}
function button(text, click) {
  const element = document.createElement('button')
  element.textContent = text
  element.onclick = handle(click)
  return element
}
function show(id) {
  const dialog = byId(id)
  dialog.querySelector('[role=alert]').textContent = ''
  dialog.showModal()
}
for (const element of document.querySelectorAll('[data-close]')) element.onclick = () => element.closest('dialog').close()
let bridge
const call = (name, params = {}) => bridge.call(name, params)
const sessions = new Map()
let profiles = []
let editing, active, reading = false
const address = profile => `${profile.username}@${profile.host}:${profile.port}`
const sameHost = (first, second) => first.host.toLowerCase() === second.host.toLowerCase() && first.port === second.port

function drawHosts() {
  const list = byId('hosts')
  list.replaceChildren()
  let previous
  for (const profile of [...profiles].sort((first, second) => first.group.localeCompare(second.group))) {
    if (!`${profile.label} ${profile.group} ${address(profile)}`.toLowerCase().includes(field('search').toLowerCase())) continue
    if (previous !== profile.group) {
      const heading = document.createElement('h4')
      heading.textContent = profile.group || '未分组'
      list.append(heading)
      previous = profile.group
    }
    const item = button(profile.label, () => login(profile))
    const detail = document.createElement('small')
    detail.textContent = address(profile)
    item.append(detail)
    list.append(item)
  }
}
async function save(next) {
  await call('save', { profiles: next })
  profiles = next
  drawHosts()
}
function authChanged() {
  const key = field('auth') === 'key'
  byId('pwdLabel').textContent = key ? '私钥口令（可选）' : '密码'
  byId('keyRow').hidden = !key
  byId('key').required = key
  byId('password').required = !key
  byId('password').value = ''
}
function login(profile) {
  editing = profile
  byId('loginForm').reset()
  authChanged()
  byId('remove').hidden = !profile
  byId('known').textContent = profile ? `已记录 ${profile.fingerprint}` : ''
  if (profile) for (const key of ['label', 'group', 'host', 'port', 'username']) byId(key).value = profile[key]
  show('login')
  byId(profile ? 'password' : 'host').focus()
}
byId('search').oninput = drawHosts
byId('auth').onchange = authChanged
byId('start').onclick = byId('add').onclick = () => login()
byId('login').onclose = () => { byId('password').value = ''; byId('key').value = '' }
byId('remove').onclick = handle(async () => {
  await save(profiles.filter(profile => profile !== editing))
  byId('login').close()
})
async function trust(profile) {
  const dialog = byId('verify')
  byId('identity').textContent = address(profile)
  byId('fingerprint').textContent = profile.fingerprint
  dialog.returnValue = ''
  dialog.showModal()
  return new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue === 'trust'), { once: true }))
}
for (const choice of byId('verify').querySelectorAll('button')) choice.onclick = handle(() => byId('verify').close(choice.value))

async function openSession() {
  const form = byId('loginForm')
  if (!form.reportValidity() || byId('open').disabled) return
  const profile = { label: field('label') || field('host'), group: field('group'), host: field('host'), port: Number(field('port')), username: field('username') }
  const known = profiles.find(item => sameHost(item, profile))
  const key = byId('key').files[0]
  const usingKey = field('auth') === 'key'
  if (usingKey && key.size > 32768) throw new Error('私钥文件超过 32 KiB')
  const remember = byId('save').checked
  const password = byId('password').value
  const controls = [...form.elements]
  controls.forEach(control => { control.disabled = true })
  byId('login').oncancel = event => event.preventDefault()
  const alert = form.querySelector('[role=alert]')
  try {
    alert.textContent = '正在验证主机…'
    profile.fingerprint = known?.fingerprint ?? (await call('probe', profile)).fingerprint
    if (!known && !await trust(profile)) { alert.textContent = ''; return }
    alert.textContent = '正在连接…'
    const auth = usingKey ? { kind: 'key', privateKey: await key.text(), passphrase: password || undefined } : { kind: 'password', password }
    const { id } = await call('open', { ...profile, auth, rows: 24, cols: 80 })
    byId('login').close()
    createTab(id, profile)
    if (remember) await save([...profiles.filter(item => item !== editing && address(item) !== address(profile)), profile])
  } finally {
    controls.forEach(control => { control.disabled = false })
    byId('login').oncancel = null
  }
}
byId('open').onclick = byId('loginForm').onsubmit = handle(openSession)
byId('loginForm').onkeydown = event => { if (event.key === 'Enter' && event.target.tagName === 'INPUT') handle(openSession)(event) }

function theme() {
  const variables = getComputedStyle(document.documentElement)
  const color = name => variables.getPropertyValue(name).trim()
  return { foreground: color('--text'), background: color('--bg'), cursor: color('--accent') }
}
function focusTab(tab) {
  active = tab
  for (const item of sessions.values()) {
    item.screen.hidden = item !== tab
    item.tab.classList.toggle('selected', item === tab)
  }
  byId('files').disabled = byId('access').disabled = !tab
  byId('welcome').hidden = !!tab
  if (tab) { tab.fit.fit(); tab.terminal.focus() }
  status(tab ? `已连接 · ${address(tab.profile)}` : '没有活动连接')
}
function drop(tab) {
  if (!sessions.delete(tab.id)) return
  tab.tab.remove()
  tab.terminal.dispose()
  tab.screen.remove()
  if (active === tab) {
    byId('browser').close()
    byId('permission').close()
    focusTab([...sessions.values()].at(-1))
  }
}
function createTab(id, profile) {
  const screen = document.createElement('div')
  screen.className = 'screen'
  byId('workspace').append(screen)
  const terminal = new Terminal({ theme: theme(), fontSize: 14, cursorBlink: true, scrollback: 5000 })
  const fit = new FitAddon()
  terminal.loadAddon(fit)
  terminal.open(screen)
  const tab = document.createElement('div')
  tab.className = 'row'
  const item = { id, profile, screen, terminal, fit, tab }
  sessions.set(id, item)
  const close = button('×', async () => { await call('close', { id }); drop(item) })
  close.title = '断开连接'
  tab.append(button(profile.label, () => focusTab(item)), close)
  byId('tabs').append(tab)
  let input = '', size, sending = false
  async function flush() {
    if (sending) return
    sending = true
    try {
      while ((input || size) && sessions.has(id)) {
        const params = { id, input: input.slice(0, 8192), size }
        input = input.slice(8192)
        size = undefined
        await call('write', params)
      }
    } catch (error) { input = ''; report(error) } finally { sending = false }
  }
  terminal.onData(data => { input += data; void flush() })
  terminal.onResize(dimensions => { size = dimensions; void flush() })
  focusTab(item)
  void readFrames()
}
async function readFrames() {
  if (reading) return
  reading = true
  try {
    while (sessions.size && document.visibilityState !== 'hidden') {
      const { frames } = await call('read', { ids: [...sessions.keys()] })
      for (const frame of frames) {
        const tab = sessions.get(frame.id)
        if (!tab) continue
        if (frame.data) tab.terminal.write(Uint8Array.from(atob(frame.data), char => char.charCodeAt(0)))
        if (frame.closed) drop(tab)
      }
    }
  } catch (error) { report(error); setTimeout(readFrames, 2000) } finally { reading = false }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void readFrames() })
new ResizeObserver(() => active?.fit.fit()).observe(byId('workspace'))

let folder = '.'
const childPath = name => `${folder.replace(/\/$/, '')}/${name}`
async function browse(path) {
  const tab = active
  const { entries } = await call('files', { id: tab.id, path })
  if (tab !== active) return
  folder = path
  byId('path').value = path
  const list = byId('entries')
  list.replaceChildren(button('↑ 上一级', () => browse(childPath('..'))))
  for (const file of entries) {
    if (['.', '..'].includes(file.name) || file.name.includes('/')) continue
    const remote = childPath(file.name)
    list.append(button(file.directory ? `▸ ${file.name}/` : `↓ ${file.name} · ${file.size} B`, async () => {
      if (file.directory) return browse(remote)
      if (file.size > 65536) throw new Error('仅支持不超过 64 KiB 的文件')
      const { saved } = await call('download', { id: tab.id, path: remote })
      byId('browser').querySelector('p').textContent = `已保存到 ${saved}`
    }))
  }
}
byId('files').onclick = handle(async () => {
  byId('entries').replaceChildren()
  byId('upload').disabled = true
  show('browser')
  await browse('.')
  byId('upload').disabled = false
})
byId('pathForm').onsubmit = byId('pathForm').querySelector('button').onclick = handle(() => browse(field('path')))
byId('upload').onchange = handle(async () => {
  const file = byId('upload').files[0]
  byId('upload').value = ''
  if (!file) return
  if (file.size > 65536) throw new Error('仅支持不超过 64 KiB 的文件')
  const id = active.id, path = childPath(file.name)
  const data = btoa(Array.from(new Uint8Array(await file.arrayBuffer()), byte => String.fromCharCode(byte)).join(''))
  await call('upload', { id, path, data })
  byId('browser').querySelector('p').textContent = `已上传 ${file.name}`
  await browse(folder)
})
byId('access').onclick = handle(async () => {
  byId('destination').textContent = address(active.profile)
  byId('chat').replaceChildren(new Option('选择聊天', ''))
  show('permission')
  for (const chat of await call('chats')) byId('chat').add(new Option(`${chat.title} · ${chat.agent} · ${chat.id.slice(0, 8)}`, chat.id))
})
byId('grant').onclick = handle(async () => {
  if (!field('chat')) throw new Error('请先选择聊天')
  const { expires } = await call('grant', { id: active.id, conversationId: field('chat'), action: field('action') })
  byId('permission').close()
  status(`已授权 ${byId('chat').selectedOptions[0].text} 申请一次 ${field('action')}，最晚 ${new Date(expires).toLocaleTimeString()} 失效`)
})
byId('revoke').onclick = handle(async () => {
  await call('revoke', { id: active.id })
  byId('permission').close()
  status('已撤销当前连接的授权')
})
connect().then(async host => {
  bridge = host
  bridge.onTheme(() => { for (const tab of sessions.values()) tab.terminal.options.theme = theme() })
  profiles = await call('list')
  drawHosts()
  status('没有活动连接')
}).catch(report)
