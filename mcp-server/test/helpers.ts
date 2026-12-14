import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { ElicitRequestSchema, type ElicitResult } from '@modelcontextprotocol/sdk/types.js'
import { ManualClock } from '../src/clock.js'
import { GuardError } from '../src/errors.js'
import { DEFAULT_USER } from '../src/http.js'
import { createMcpServer } from '../src/mcp.js'
import { createWorld, type World } from '../src/service.js'
import type { Lang } from '../src/text.js'

export type Approver = (message: string, defaults: Record<string, unknown>) => ElicitResult

export const accept: Approver = () => ({ action: 'accept', content: {} })
export const decline: Approver = () => ({ action: 'decline' })

export interface Harness {
  world: World
  clock: ManualClock
  client: Client
  user: string
  /** Calls one of the four actions; `text` is what the person reads, `data` what the model also gets. */
  call: (name: string, args?: Record<string, unknown>) => Promise<{ isError: boolean; text: string; data: any; raw: any }>
  setApprover: (a: Approver) => void
  /** Messages the approval window showed. */
  prompts: string[]
}

/** A world plus an MCP client connected in memory as `user` (the demo profile by default). */
export async function connect(user = DEFAULT_USER, opts: { world?: World; clock?: ManualClock; elicitation?: boolean; lang?: Lang } = {}): Promise<Harness> {
  const clock = opts.clock ?? new ManualClock()
  const world = opts.world ?? createWorld(clock)
  const server = createMcpServer(world, { user, lang: opts.lang ?? 'ru' })
  const client = new Client({ name: 'test-client', version: '0.0.0' }, { capabilities: opts.elicitation === false ? {} : { elicitation: { form: {} } } })
  let approver: Approver = accept
  const prompts: string[] = []
  if (opts.elicitation !== false) {
    client.setRequestHandler(ElicitRequestSchema, async (req) => {
      const params = req.params as { message: string; requestedSchema?: { properties?: Record<string, { default?: unknown }> } }
      prompts.push(params.message)
      const defaults = Object.fromEntries(Object.entries(params.requestedSchema?.properties ?? {}).map(([k, v]) => [k, v.default]))
      const r = approver(params.message, defaults)
      return r.action === 'accept' ? { action: 'accept', content: { ...defaults, ...(r.content ?? {}) } } : r
    })
  }
  const [a, b] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(a), client.connect(b)])
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const raw = await client.callTool({ name, arguments: args })
    const text = (raw.content as Array<{ text: string }>)[0]?.text ?? ''
    return { isError: Boolean(raw.isError), text, data: raw.structuredContent as any, raw }
  }
  return { world, clock: world.clock as ManualClock, client, user, call, setApprover: (x) => (approver = x), prompts }
}

/** The happy path up to a prepared (not yet approved) Northpeak draft. */
export async function prepareNorthpeak(h: Harness) {
  const res = await h.call('prepare_followup_draft', { company: 'Northpeak Logistics' })
  if (res.isError) throw new Error(res.text)
  const proposal = h.world.service.openProposals(h.user).filter((p) => p.dealId === 'northpeak').at(-1)!
  return { res, proposal }
}

/** The service-level error code of something that should be refused. */
export function codeOf(fn: () => unknown): string {
  try {
    fn()
  } catch (e) {
    if (e instanceof GuardError) return e.code
    throw e
  }
  return 'no_error'
}
