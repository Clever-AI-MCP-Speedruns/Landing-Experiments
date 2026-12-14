// `npm run tour`: prints exactly what a salesperson sees in Claude: the one-click scenarios, the
// tool names and hints, and every answer along the whole path (including the approval window).
// It is a real MCP client talking to the real server in memory; nothing here is mocked.
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { ElicitRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { createMcpServer } from './mcp.js'
import { createWorld } from './service.js'
import { DEFAULT_USER } from './http.js'
import { defaultLang, type Lang } from './text.js'

const arg = process.argv.indexOf('--lang')
const lang: Lang = arg > 0 ? (process.argv[arg + 1] === 'en' ? 'en' : 'ru') : defaultLang()

const world = createWorld()
const server = createMcpServer(world, { user: DEFAULT_USER, lang })
const client = new Client({ name: 'tour', version: '0.0.0' }, { capabilities: { elicitation: { form: {} } } })
client.setRequestHandler(ElicitRequestSchema, async (req) => {
  const p = req.params as { message: string; requestedSchema?: { properties?: Record<string, { default?: unknown }> } }
  console.log(box('APPROVAL WINDOW (the person clicks Approve)', p.message))
  return { action: 'accept', content: Object.fromEntries(Object.entries(p.requestedSchema?.properties ?? {}).map(([k, v]) => [k, v.default])) }
})
const [a, b] = InMemoryTransport.createLinkedPair()
await Promise.all([server.connect(a), client.connect(b)])

function box(title: string, body: string) {
  return `\n┌─ ${title}\n${body.split('\n').map((l) => '│ ' + l).join('\n')}\n└─`
}
async function say(title: string, name: string, args: Record<string, unknown> = {}) {
  const r = await client.callTool({ name, arguments: args })
  const text = (r.content as Array<{ text: string }>)[0].text
  console.log(box(`${title}${r.isError ? '  [stopped]' : ''}`, text))
}

console.log('=== ONE-CLICK SCENARIOS (as listed in Claude) ===')
for (const p of (await client.listPrompts()).prompts) console.log(`• ${p.title}\n    ${p.description}`)
console.log('\n=== CONNECTOR ACTIONS (titles and descriptions) ===')
for (const t of (await client.listTools()).tools) console.log(`• ${t.title}\n    ${t.description}`)

console.log('\n=== SCENARIO 1: this week’s quiet deals ===')
await say('Find quiet deals', 'review_quiet_deals')
await say('Draft: Halvorsen', 'prepare_followup_draft', { company: 'Halvorsen' })
await say('Draft: Corvid (contact replied STOP)', 'prepare_followup_draft', { company: 'Corvid' })
await say('Draft: Tessaract (two dates)', 'prepare_followup_draft', { company: 'Tessaract' })
await say('Draft: Tessaract, option 1', 'prepare_followup_draft', { company: 'Tessaract', date_option: 1 })

console.log('\n=== SCENARIO 2: check Northpeak ===')
await say('Draft: Northpeak', 'prepare_followup_draft', { company: 'Northpeak Logistics' })
await say('Approve and save', 'approve_and_save_draft', { company: 'Northpeak Logistics' })
await say('Approve again (already saved)', 'approve_and_save_draft', { company: 'Northpeak Logistics' })

console.log('\n=== SCENARIO 3: audit log ===')
await say('Audit log', 'view_audit_log')
await client.close()
