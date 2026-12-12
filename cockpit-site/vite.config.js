import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'

const METHODS = ['GET', 'POST', 'PATCH', 'PUT', 'DELETE']

// Serves the Vercel functions in /api during `npm run dev`, with the same Web
// Request -> Response handlers that run on Vercel. Server env comes from .env.local.
function vercelApiInDev() {
  return {
    name: 'vercel-api-in-dev',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(server.config.mode, server.config.root, '')
      for (const [k, v] of Object.entries(env)) if (process.env[k] == null) process.env[k] = v
      server.middlewares.use(async (req, res, next) => {
        const path = (req.url || '').split('?')[0].replace(/\/+$/, '')
        if (!path.startsWith('/api/') || path.includes('..') || /\/_/.test(path)) return next()
        const file = [`${path}.js`, `${path}/index.js`].map((p) => resolve(server.config.root, `.${p}`)).find(existsSync)
        if (!file) return next()
        try {
          const mod = await server.ssrLoadModule(file)
          const handler = METHODS.includes(req.method) ? mod[req.method] : null
          if (!handler) {
            res.statusCode = 405
            res.setHeader('allow', METHODS.filter((m) => mod[m]).join(', '))
            return res.end()
          }
          const chunks = []
          for await (const c of req) chunks.push(c)
          const headers = new Headers()
          const HOP = new Set(['transfer-encoding', 'content-length', 'connection', 'keep-alive'])
          for (const [k, v] of Object.entries(req.headers)) if (v != null && !HOP.has(k)) headers.set(k, Array.isArray(v) ? v.join(', ') : v)
          if (!headers.has('x-forwarded-for')) headers.set('x-forwarded-for', req.socket.remoteAddress || '127.0.0.1')
          const request = new Request(`http://${req.headers.host}${req.url}`, {
            method: req.method,
            headers,
            body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
          })
          const response = await handler(request)
          res.statusCode = response.status
          response.headers.forEach((v, k) => res.setHeader(k, v))
          res.end(Buffer.from(await response.arrayBuffer()))
        } catch (err) {
          server.ssrFixStacktrace?.(err)
          console.error(err)
          res.statusCode = 500
          res.setHeader('content-type', 'application/json')
          res.end(JSON.stringify({ ok: false, error: 'server_error' }))
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), vercelApiInDev()],
  server: { port: 5180 },
})
