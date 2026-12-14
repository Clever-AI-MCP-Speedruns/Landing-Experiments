// Claude Desktop entry point: the app starts this program itself (no terminal, no headers, no URLs
// for the user). MCP talks over stdin/stdout, so every log line goes to stderr. A tiny local web
// page runs alongside only for the approval link, in case the app cannot show an approval window.
import { createMcpExpressApp } from '@modelcontextprotocol/sdk/server/express.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import type { AddressInfo } from 'node:net'
import { ApprovalPages } from './approvalPage.js'
import { DEFAULT_USER } from './http.js'
import { createMcpServer } from './mcp.js'
import { createWorld } from './service.js'
import { defaultLang } from './text.js'

const world = createWorld()
const lang = defaultLang()
let port = 0
const approvalPages = new ApprovalPages(world, () => `http://127.0.0.1:${port}`, lang)

const app = createMcpExpressApp({ host: '127.0.0.1' })
app.use(approvalPages.router())
const web = app.listen(0, '127.0.0.1', () => {
  port = (web.address() as AddressInfo).port
  console.error(`clever-ai-mcp: approval page on http://127.0.0.1:${port} (only used if the app cannot show an approval window)`)
})

const server = createMcpServer(world, { user: process.env.DEFAULT_REP ?? DEFAULT_USER, approvalPages, lang })
await server.connect(new StdioServerTransport())
console.error('clever-ai-mcp: ready (synthetic data, in-memory state)')

const shutdown = () => {
  web.close()
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
process.stdin.on('close', shutdown)
