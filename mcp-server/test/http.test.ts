// End to end over Streamable HTTP: the transport a Claude custom connector uses.
import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { ElicitRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { createHttpApp } from '../src/http.js'
import { createWorld, type World } from '../src/service.js'

let world: World
let server: Server
let base: string
let closeApp: () => Promise<void>

beforeAll(async () => {
  world = createWorld()
  // Base URL is known only after listen; approval links are built lazily from it.
  const { app, close } = createHttpApp(world, { baseUrl: () => base })
  closeApp = close
  await new Promise<void>((r) => {
    server = app.listen(0, '127.0.0.1', () => r())
  })
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(async () => {
  await closeApp()
  await new Promise((r) => server.close(r))
})

/** `rep` undefined = no header at all, as in a normal Claude connector. */
async function client(rep: string | undefined, elicitation: boolean) {
  const c = new Client({ name: 'http-test', version: '0.0.0' }, { capabilities: elicitation ? { elicitation: { form: {} } } : {} })
  if (elicitation) c.setRequestHandler(ElicitRequestSchema, async () => ({ action: 'accept', content: {} }))
  await c.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: rep ? { 'X-Rep-Id': rep } : {} } }))
  return c
}
const say = async (c: Client, name: string, args: Record<string, unknown> = {}) => {
  const r = await c.callTool({ name, arguments: args })
  return { text: (r.content as Array<{ text: string }>)[0].text, data: r.structuredContent as any, isError: Boolean(r.isError) }
}

describe('Streamable HTTP', () => {
  it('runs the whole scenario with no profile header, as the demo profile', async () => {
    const c = await client(undefined, true)
    expect((await c.listTools()).tools.map((t) => t.name).sort()).toEqual(['approve_and_save_draft', 'prepare_followup_draft', 'review_quiet_deals', 'view_audit_log'])
    expect((await c.listPrompts()).prompts).toHaveLength(3)

    expect((await say(c, 'review_quiet_deals')).data.quiet_deals).toHaveLength(5)
    await say(c, 'prepare_followup_draft', { company: 'Halvorsen' })
    const done = await say(c, 'approve_and_save_draft', { company: 'Halvorsen' })
    expect(done.data.ok).toBe(true)
    expect(world.crm.peek('halvorsen')!['Next Step']).toBe('Revised pricing (3-yr) to CFO review')
    expect(world.mailbox.listDrafts('demo-sales-rep')).toHaveLength(1)
    await c.close()
  })

  it('still lets a header pick another demo profile', async () => {
    const c = await client('maya.chen', true)
    await say(c, 'prepare_followup_draft', { company: 'Meridian' })
    await say(c, 'approve_and_save_draft')
    expect(world.mailbox.listDrafts('maya.chen')).toHaveLength(1)
    await c.close()
  })

  it('falls back to a single-use approval page when the app cannot show an approval window', async () => {
    const c = await client('page.user', false)
    const prep = await say(c, 'prepare_followup_draft', { company: 'Northpeak' })
    expect(prep.isError).toBe(false)
    const ap = await say(c, 'approve_and_save_draft', { company: 'Northpeak' })
    expect(ap.data.waiting_for_person).toBe(true)
    const url = ap.text.match(/https?:\/\/\S+\/approve\/\S+/)![0]
    expect(world.crm.peek('northpeak')!['Next Step']).toBe('Follow up') // nothing yet

    const html = await (await fetch(url)).text()
    expect(html).toContain('Send us the security review packet')
    expect(html).toContain('Одобрить')
    expect(html).not.toMatch(/apt_/)
    const post = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'action=approve' })
    expect(post.status).toBe(200)
    expect(await post.text()).toContain('сохранено в «Черновики»')
    expect(world.crm.peek('northpeak')!['Next Step']).toBe('Send security packet; Chicago pilot in Jan')
    // Single use.
    expect((await fetch(url, { method: 'POST', body: 'action=approve', headers: { 'content-type': 'application/x-www-form-urlencoded' } })).status).toBe(404)
    // Asked again after approving in the browser: just reports it.
    const first = (await say(c, 'approve_and_save_draft', { company: 'Northpeak' })).text
    expect(first).toContain('Готово')
    expect(first).not.toContain('Уже сохранено раньше') // first time Claude reports it
    expect((await say(c, 'approve_and_save_draft', { company: 'Northpeak' })).text).toContain('Уже сохранено раньше')
    await c.close()
  })

  it('rejects requests without a session and serves the audit CSV', async () => {
    const r = await fetch(`${base}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) })
    expect(r.status).toBe(400)
    const csv = await (await fetch(`${base}/audit.csv?user=page.user`)).text()
    expect(csv).toContain('"approval_page"')
  })
})
