// `npm run e2e:desktop`: starts the server exactly as Claude Desktop does (command, args and env taken
// from claude_desktop_config.json) and drives the Northpeak scenario over stdio twice:
//   A. an app that shows the approval window (MCP form elicitation): prepare → approve in the window → audit log
//   B. an app without it: prepare → single-use approval link → approve on the page → audit log
// Exits non-zero on the first failure. Touches nothing outside the server's own in-memory demo data.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir, platform } from 'node:os'
import { join } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { ElicitRequestSchema } from '@modelcontextprotocol/sdk/types.js'

function configFile() {
  if (process.env.CLAUDE_DESKTOP_CONFIG) return process.env.CLAUDE_DESKTOP_CONFIG
  if (platform() === 'win32') {
    const pk = join(process.env.LOCALAPPDATA ?? '', 'Packages')
    const store = existsSync(pk) ? readdirSync(pk).find((d) => d.startsWith('Claude_')) : undefined
    // Newer Store builds move their data to %LOCALAPPDATA%\Claude-Data\claude_<id>: that config is the live one.
    const moved = store && join(process.env.LOCALAPPDATA ?? '', 'Claude-Data', store.toLowerCase(), 'claude_desktop_config.json')
    if (moved && existsSync(moved)) return moved
    const msix = store && join(pk, store, 'LocalCache', 'Roaming', 'Claude', 'claude_desktop_config.json')
    if (msix && existsSync(msix)) return msix
    return join(process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), 'Claude', 'claude_desktop_config.json')
  }
  if (platform() === 'darwin') return join(homedir(), 'Library', 'Application Support', 'Claude', 'claude_desktop_config.json')
  return join(homedir(), '.config', 'Claude', 'claude_desktop_config.json')
}

let failed = false
const check = (ok, what) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`)
  if (!ok) failed = true
  return ok
}

const file = configFile()
const entry = JSON.parse(readFileSync(file, 'utf8')).mcpServers?.['clever-ai-sales']
console.log(`Config: ${file}`)
if (!check(Boolean(entry), 'the config has a "clever-ai-sales" server')) process.exit(1)
check(existsSync(entry.command), `command exists: ${entry.command}`)
check(entry.args?.length === 1 && existsSync(entry.args[0]), `built server exists: ${entry.args?.[0]}`)

async function connect(withWindow) {
  const stderr = []
  const transport = new StdioClientTransport({ command: entry.command, args: entry.args, env: { ...process.env, ...(entry.env ?? {}) }, stderr: 'pipe' })
  transport.stderr?.on('data', (b) => stderr.push(String(b)))
  const client = new Client({ name: 'e2e-desktop', version: '1.0.0' }, { capabilities: withWindow ? { elicitation: { form: {} } } : {} })
  const windows = []
  if (withWindow) {
    client.setRequestHandler(ElicitRequestSchema, async (req) => {
      windows.push(req.params)
      // The person clicks Approve without changing anything: send back the defaults shown in the window.
      const props = req.params.requestedSchema?.properties ?? {}
      return { action: 'accept', content: Object.fromEntries(Object.entries(props).map(([k, v]) => [k, v.default])) }
    })
  }
  const started = Date.now()
  await client.connect(transport)
  return { client, windows, stderr, startMs: Date.now() - started, close: () => client.close() }
}
const call = async (client, name, args = {}) => {
  const r = await client.callTool({ name, arguments: args })
  return { text: r.content?.[0]?.text ?? '', isError: Boolean(r.isError), data: r.structuredContent }
}

// ---- A: approval window ----
console.log('\nA. Claude app with the approval window')
{
  const s = await connect(true)
  check(s.startMs < 5000, `server started over stdio in ${s.startMs} ms`)
  const tools = (await s.client.listTools()).tools.map((t) => t.name).sort()
  check(JSON.stringify(tools) === JSON.stringify(['approve_and_save_draft', 'prepare_followup_draft', 'review_quiet_deals', 'view_audit_log']), `four actions: ${tools.join(', ')}`)
  const prompts = (await s.client.listPrompts()).prompts
  check(prompts.length === 3, `three scenarios: ${prompts.map((p) => p.title).join(' | ')}`)
  const np = prompts.find((p) => /Northpeak/.test(p.title ?? ''))
  check(Boolean(np) && (await s.client.getPrompt({ name: np.name })).messages.length === 1, 'the Northpeak scenario loads')

  const prep = await call(s.client, 'prepare_followup_draft', { company: 'Northpeak Logistics' })
  check(!prep.isError && /Drafted for Northpeak Logistics/.test(prep.text), 'draft prepared for Northpeak Logistics')
  check(/\[1\] Priya Raman/.test(prep.text) && /Proposed CRM update/.test(prep.text), 'draft shows quote sources and the CRM update')

  const appr = await call(s.client, 'approve_and_save_draft', { company: 'Northpeak' })
  check(s.windows.length === 1 && /Approve the update for Northpeak Logistics/.test(s.windows[0].message), 'approval window shown with the exact changes')
  check(!appr.isError && /^Done\./.test(appr.text) && /has not been sent/.test(appr.text), 'approved: saved to Drafts, not sent, CRM updated')

  const log = await call(s.client, 'view_audit_log')
  check(/Northpeak Logistics: approved by you/.test(log.text) && /Integrity check passed/.test(log.text), 'audit log shows the approval and passes the integrity check')
  check(!s.stderr.join('').match(/error|exception/i), 'no errors on the server’s stderr')
  await s.close()
}

// ---- B: fallback link ----
console.log('\nB. Claude app without the approval window (fallback link)')
{
  const s = await connect(false)
  await call(s.client, 'prepare_followup_draft', { company: 'Northpeak' })
  const link = await call(s.client, 'approve_and_save_draft', { company: 'Northpeak' })
  const url = /(http:\/\/127\.0\.0\.1:\d+\/approve\/[\w-]+)/.exec(link.text)?.[1]
  check(Boolean(url) && /Nothing is saved or written until you approve/.test(link.text), 'answer gives a single-use approval link')
  if (url) {
    const page = await fetch(url)
    const html = await page.text()
    check(page.ok && /Approve changes for Northpeak Logistics/.test(html), 'approval page opens on localhost')
    const post = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ action: 'approve' }) })
    check(post.ok && /Approved/.test(await post.text()), 'clicking Approve on the page saves the draft')
    check((await fetch(url)).status === 404, 'the link cannot be used twice')
  }
  const after = await call(s.client, 'approve_and_save_draft', { company: 'Northpeak' })
  check(/^Done\./.test(after.text), 'back in Claude, “done” reports the result')
  const log = await call(s.client, 'view_audit_log', { company: 'Northpeak' })
  check(/Northpeak Logistics: approved by you/.test(log.text) && /Integrity check passed/.test(log.text), 'audit log records the link approval')
  check(!s.stderr.join('').match(/error|exception/i), 'no errors on the server’s stderr')
  await s.close()
}

console.log(failed ? '\nSome checks failed.' : '\nAll checks passed: the server starts and runs the scenario the way Claude Desktop launches it.')
process.exit(failed ? 1 : 0)
