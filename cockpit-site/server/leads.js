// Pilot lead model: validation, the columns we store and export, and CSV output.
import { HttpError } from './http.js'

export const SIZES = ['s', 'm', 'l', 'xl']
export const SIZE_LABELS = { s: '1–99', m: '100–499', l: '500–1,999', xl: '2,000+' }
export const STATUSES = ['new', 'contacted', 'qualified', 'pilot', 'won', 'lost', 'spam']
export const ROLES = ['VP / Head of Sales', 'Head of RevOps / Sales Ops', 'SDR / BDR manager', 'Account executive', 'IT / Security', 'Other']
export const CRMS = ['Salesforce', 'HubSpot', 'Dynamics 365', 'Other']
export const PLANS = ['team', 'enterprise', 'none', 'unsure'] // Claude plan: the connector needs Team or Enterprise
export const USE_CASES = ['Post-call follow-ups', 'Stalled deals', 'CRM hygiene with citations']
export const FREE_DOMAINS = ['gmail.com', 'googlemail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'live.com', 'icloud.com', 'me.com', 'aol.com', 'proton.me', 'protonmail.com', 'gmx.com', 'mail.ru', 'yandex.ru', 'zoho.com']

// Same rule as the database check constraint.
export const EMAIL_RE = /^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i

// Column order for the table, CSV, XLSX and the Google Sheets webhook.
export const COLUMNS = [
  ['created_at', 'Created at (UTC)'],
  ['status', 'Status'],
  ['email', 'Email'],
  ['name', 'Name'],
  ['company', 'Company'],
  ['company_size', 'Company size'],
  ['role', 'Role'],
  ['crm', 'CRM'],
  ['claude_plan', 'Claude plan'],
  ['use_case', 'Use case'],
  ['message', 'Message'],
  ['lang', 'Language'],
  ['utm_source', 'utm_source'],
  ['utm_medium', 'utm_medium'],
  ['utm_campaign', 'utm_campaign'],
  ['utm_term', 'utm_term'],
  ['utm_content', 'utm_content'],
  ['referrer', 'Referrer'],
  ['landing_path', 'Landing path'],
  ['notes', 'Notes'],
  ['id', 'ID'],
]

// Strip control characters, collapse whitespace, cap length. Empty -> null.
function clean(v, max, { multiline = false } = {}) {
  if (v == null) return null
  // oxlint-disable-next-line no-control-regex
  let s = String(v).replace(multiline ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, ' ')
  s = multiline ? s.replace(/[ \t]+/g, ' ').trim() : s.replace(/\s+/g, ' ').trim()
  return s ? s.slice(0, max) : null
}

const oneOf = (v, list) => (list.includes(v) ? v : null)

// Validates a submission from the form. Throws HttpError(422, code, { field }) on bad input.
export function normalizeLead(body) {
  // Too long is invalid, not truncated: slicing first could turn it into a different address.
  if (String(body.email ?? '').trim().length > 254) throw new HttpError(422, 'invalid_email', { field: 'email' })
  const email = clean(body.email, 254)?.toLowerCase() || ''
  if (!EMAIL_RE.test(email)) throw new HttpError(422, 'invalid_email', { field: 'email' })
  const domain = email.split('@')[1]
  if (FREE_DOMAINS.includes(domain)) throw new HttpError(422, 'personal_email', { field: 'email' })
  const company = clean(body.company, 160)
  if (!company) throw new HttpError(422, 'required', { field: 'company' })
  const size = oneOf(body.company_size ?? body.size, SIZES)
  if (!size) throw new HttpError(422, 'required', { field: 'size' })

  const utm = body.utm && typeof body.utm === 'object' ? body.utm : {}
  let path = clean(body.landing_path, 300)
  if (path && !path.startsWith('/')) path = null
  let referrer = clean(body.referrer, 500)
  if (referrer && !/^https?:\/\//i.test(referrer)) referrer = null

  return {
    email,
    name: clean(body.name, 120),
    company,
    company_size: size,
    role: oneOf(body.role, ROLES),
    crm: oneOf(body.crm, CRMS),
    claude_plan: oneOf(body.claude_plan, PLANS),
    use_case: oneOf(body.use_case, USE_CASES),
    message: clean(body.message, 1000, { multiline: true }),
    lang: body.lang === 'ru' ? 'ru' : 'en',
    utm_source: clean(utm.utm_source, 120),
    utm_medium: clean(utm.utm_medium, 120),
    utm_campaign: clean(utm.utm_campaign, 160),
    utm_term: clean(utm.utm_term, 160),
    utm_content: clean(utm.utm_content, 160),
    referrer,
    landing_path: path,
  }
}

export const isQualified = (lead) => lead.company_size !== 's'

export function cellValue(row, key) {
  const v = row[key]
  if (v == null) return ''
  if (key === 'company_size') return SIZE_LABELS[v] || v
  return String(v)
}

// RFC 4180 CSV with a UTF-8 BOM so Excel opens Cyrillic correctly. Cells that start with
// = + - @ are prefixed with ' so a spreadsheet never evaluates submitted text as a formula.
export function toCsv(rows) {
  const esc = (s) => {
    let v = String(s)
    if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`
    return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
  }
  const lines = [COLUMNS.map(([, label]) => esc(label)).join(',')]
  for (const r of rows) lines.push(COLUMNS.map(([k]) => esc(cellValue(r, k))).join(','))
  return `﻿${lines.join('\r\n')}\r\n`
}
