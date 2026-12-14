import { createHttpApp, DEFAULT_USER } from './http.js'
import { createWorld } from './service.js'

const port = Number(process.env.PORT ?? 3333)
const host = process.env.HOST ?? '127.0.0.1'
const baseUrl = process.env.PUBLIC_URL ?? `http://localhost:${port}`
const allowedHosts = process.env.ALLOWED_HOSTS?.split(',').map((s) => s.trim()).filter(Boolean)

const world = createWorld()
const { app, close } = createHttpApp(world, { host, baseUrl, defaultUser: process.env.DEFAULT_REP ?? DEFAULT_USER, allowedHosts })

const server = app.listen(port, host, () => {
  console.log(`clever-ai-mcp listening on ${baseUrl}/mcp (Streamable HTTP, synthetic data, in-memory state)`)
})

const shutdown = async () => {
  await close()
  server.close(() => process.exit(0))
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
