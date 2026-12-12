// Small helpers shared by the /api functions (Vercel Node runtime, Web Request/Response).
import { createHash, timingSafeEqual } from 'node:crypto'

export class HttpError extends Error {
  constructor(status, code, extra = {}) {
    super(code)
    this.status = status
    this.code = code
    this.extra = extra
  }
}

export function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  })
}

export const fail = (err) => {
  if (err instanceof HttpError) return json(err.status, { ok: false, error: err.code, ...err.extra }, err.extra.retryAfter ? { 'retry-after': String(err.extra.retryAfter) } : {})
  console.error('[api] unexpected error', err)
  return json(500, { ok: false, error: 'server_error' })
}

export async function readJson(request, limit = 16_000) {
  const type = request.headers.get('content-type') || ''
  if (!type.includes('application/json')) throw new HttpError(415, 'json_required')
  const text = await request.text()
  if (text.length > limit) throw new HttpError(413, 'too_large')
  try {
    const body = JSON.parse(text || '{}')
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('not an object')
    return body
  } catch {
    throw new HttpError(400, 'bad_json')
  }
}

export function clientIp(request) {
  const fwd = request.headers.get('x-forwarded-for') || ''
  return fwd.split(',')[0].trim() || request.headers.get('x-real-ip') || 'unknown'
}

// Best-effort limiter. Serverless instances don't share memory, so this slows down a single
// noisy client rather than enforcing a global quota (use Vercel Firewall rate limits for that).
const hits = new Map()
export function rateLimit(key, max, windowMs) {
  const now = Date.now()
  const list = (hits.get(key) || []).filter((t) => now - t < windowMs)
  if (list.length >= max) {
    hits.set(key, list)
    throw new HttpError(429, 'rate_limited', { retryAfter: Math.ceil((windowMs - (now - list[0])) / 1000) })
  }
  list.push(now)
  hits.set(key, list)
  if (hits.size > 5000) hits.clear()
}

const digest = (s) => createHash('sha256').update(String(s)).digest()

// Admin endpoints use `Authorization: Bearer <ADMIN_TOKEN>`. Compared in constant time.
// Wrong tokens are counted per IP: after 20 failures in 10 minutes that IP gets 429s.
const AUTH_FAILS = 20
const AUTH_WINDOW = 10 * 60_000
export function requireAdmin(request) {
  const token = process.env.ADMIN_TOKEN || ''
  if (token.length < 24) throw new HttpError(503, 'admin_not_configured')
  const key = `authfail:${clientIp(request)}`
  const now = Date.now()
  const recent = (hits.get(key) || []).filter((t) => now - t < AUTH_WINDOW)
  if (recent.length >= AUTH_FAILS) throw new HttpError(429, 'rate_limited', { retryAfter: Math.ceil((AUTH_WINDOW - (now - recent[0])) / 1000) })
  const given = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!given || !timingSafeEqual(digest(given), digest(token))) {
    hits.set(key, [...recent, now])
    throw new HttpError(401, 'unauthorized')
  }
}
