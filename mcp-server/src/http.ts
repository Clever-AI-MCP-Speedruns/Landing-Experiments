// Streamable HTTP transport (stateful: one MCP session per client, needed for elicitation).
import { randomUUID } from 'node:crypto'
import type { Express, Request, Response } from 'express'
import { createMcpExpressApp } from '@modelcontextprotocol/sdk/server/express.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js'
import { ApprovalPages } from './approvalPage.js'
import { createMcpServer } from './mcp.js'
import type { World } from './service.js'

/** Who the demo acts as when the client sends no X-Rep-Id header. */
export const DEFAULT_USER = 'demo-sales-rep'

export interface HttpOptions {
  host?: string
  /** Public base URL, used for approval links (a function when it is known only after listen). */
  baseUrl: string | (() => string)
  /** User when the client sends no X-Rep-Id header. */
  defaultUser?: string
  allowedHosts?: string[]
}

/**
 * Prototype identity: the X-Rep-Id header, or the default user. There is no OAuth here, so this is
 * NOT authentication; a real deployment takes the user from the connector's OAuth sign-in.
 */
export function userFrom(req: Request, fallback: string): string {
  const raw = req.header('x-rep-id')?.trim().toLowerCase()
  return raw && /^[a-z0-9._-]{1,64}$/.test(raw) ? raw : fallback
}

export function createHttpApp(world: World, opts: HttpOptions): { app: Express; close: () => Promise<void> } {
  const app = createMcpExpressApp({ host: opts.host ?? '127.0.0.1', allowedHosts: opts.allowedHosts })
  const approvalPages = new ApprovalPages(world, opts.baseUrl)
  const transports = new Map<string, StreamableHTTPServerTransport>()
  const defaultUser = opts.defaultUser ?? DEFAULT_USER

  app.get('/', (_req, res) => {
    const base = typeof opts.baseUrl === 'function' ? opts.baseUrl() : opts.baseUrl
    res.json({ name: 'clever-ai-mcp', mcp: `${base}/mcp`, transport: 'streamable-http', data: 'synthetic', sessions: transports.size })
  })

  app.use(approvalPages.router())

  // CSV export of the audit log, filterable per user (prototype: unauthenticated, localhost only).
  app.get('/audit.csv', (req, res) => {
    const user = typeof req.query.user === 'string' ? req.query.user : undefined
    res.type('text/csv').send(world.audit.toCsv({ user }))
  })

  app.post('/mcp', async (req: Request, res: Response) => {
    const sid = req.header('mcp-session-id')
    let transport = sid ? transports.get(sid) : undefined
    if (!transport) {
      if (sid || !isInitializeRequest(req.body)) {
        res.status(sid ? 404 : 400).json({ jsonrpc: '2.0', error: { code: -32000, message: sid ? 'Unknown or expired session' : 'Bad request: send initialize first' }, id: null })
        return
      }
      const user = userFrom(req, defaultUser)
      const t: StreamableHTTPServerTransport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: (id) => void transports.set(id, t),
      })
      t.onclose = () => {
        if (t.sessionId) transports.delete(t.sessionId)
      }
      await createMcpServer(world, { user, approvalPages }).connect(t)
      transport = t
    }
    await transport.handleRequest(req, res, req.body)
  })

  const sessionRequest = async (req: Request, res: Response) => {
    const sid = req.header('mcp-session-id')
    const transport = sid ? transports.get(sid) : undefined
    if (!transport) return void res.status(sid ? 404 : 400).send('Unknown or missing session')
    await transport.handleRequest(req, res)
  }
  app.get('/mcp', sessionRequest)
  app.delete('/mcp', sessionRequest)

  const close = async () => {
    await Promise.all([...transports.values()].map((t) => t.close()))
    transports.clear()
  }
  return { app, close }
}
