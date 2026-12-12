// Where pilot leads go: Supabase (table public.pilot_leads) and, optionally, a Google Sheet.
import { createClient } from '@supabase/supabase-js'
import { COLUMNS, cellValue } from './leads.js'

const env = (...names) => names.map((n) => process.env[n]).find(Boolean) || ''
const url = () => env('SUPABASE_URL', 'VITE_SUPABASE_URL')
// The publishable (anon) key is enough to insert: RLS allows anon INSERT and nothing else.
const publicKey = () => env('SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_SUPABASE_ANON_KEY')
// The secret (service role) key reads and exports leads. Server only; never prefix it with VITE_.
const secretKey = () => env('SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY')
const sheetsUrl = () => env('GOOGLE_SHEETS_WEBHOOK_URL')
// https only; plain http is allowed for a local test receiver.
const SHEETS_URL_RE = /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/)/

const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
let anon = null
let admin = null

export const config = () => ({
  storage: Boolean(url() && publicKey()),
  admin: Boolean(url() && secretKey() && (process.env.ADMIN_TOKEN || '').length >= 24),
  sheets: SHEETS_URL_RE.test(sheetsUrl()) && Boolean(process.env.GOOGLE_SHEETS_WEBHOOK_SECRET),
})

export function anonDb() {
  if (!url() || !publicKey()) return null
  anon ??= createClient(url(), publicKey(), opts)
  return anon
}

export function adminDb() {
  if (!url() || !secretKey()) return null
  admin ??= createClient(url(), secretKey(), opts)
  return admin
}

// Inserts without reading back (anon has no SELECT). Returns 'created' | 'duplicate'.
export async function insertLead(lead) {
  const { error } = await anonDb().from('pilot_leads').insert(lead)
  if (!error) return 'created'
  if (error.code === '23505') return 'duplicate'
  const e = new Error(`supabase insert failed: ${error.code || ''} ${error.message}`)
  e.storage = true
  throw e
}

/**
 * Posts the lead to a Google Apps Script web app (see docs/google-sheets-webhook.gs).
 * Apps Script can't read request headers, so the shared secret travels in the body.
 */
export async function sendToSheets(lead, status) {
  const target = sheetsUrl()
  if (!SHEETS_URL_RE.test(target)) return 'skipped'
  const row = Object.fromEntries(COLUMNS.map(([k]) => [k, cellValue({ status: 'new', created_at: new Date().toISOString(), ...lead }, k)]))
  const res = await fetch(target, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ secret: process.env.GOOGLE_SHEETS_WEBHOOK_SECRET || '', event: 'pilot_lead.created', duplicate: status === 'duplicate', columns: COLUMNS.map(([k, label]) => ({ key: k, label })), lead: row }),
    redirect: 'follow',
    signal: AbortSignal.timeout(12_000), // Apps Script may wait up to 10s for its lock
  })
  // Apps Script answers 200 even when the script rejects the call, so read its { ok } too.
  const data = await res.json().catch(() => null)
  if (!res.ok || data?.ok === false) throw new Error(`sheets webhook responded ${res.status} ${data?.error || ''}`)
  return 'sent'
}
