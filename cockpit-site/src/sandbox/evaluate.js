// Sandbox "run" pipeline: compose the draft from run settings, build the tool-call trace,
// and score the output with a rule-based judge. Everything is deterministic and runs in the
// browser on synthetic data; the UI labels it as a simulated judge.
import { fill, lineById, longDate } from './helpers.js'

export const DEFAULT_SETTINGS = { length: 'standard', cite: true, ask: true }
export const LENGTHS = { short: 60, standard: 110, long: 160 }
export const CRITERIA = ['grounding', 'completeness', 'tools', 'instructions', 'efficiency']
export const PASS = 8.5
export const WARN = 6

// Accepts anything (e.g. from localStorage) and returns valid settings.
export function normSettings(s) {
  const o = s && typeof s === 'object' ? s : {}
  return {
    length: Object.hasOwn(LENGTHS, o.length) ? o.length : DEFAULT_SETTINGS.length,
    cite: typeof o.cite === 'boolean' ? o.cite : DEFAULT_SETTINGS.cite,
    ask: typeof o.ask === 'boolean' ? o.ask : DEFAULT_SETTINGS.ask,
  }
}

export const sameSettings = (a, b) => a.length === b.length && a.cite === b.cite && a.ask === b.ask
export const statusOf = (score) => (score >= PASS ? 'pass' : score >= WARN ? 'warn' : 'fail')
const clamp = (n) => Math.max(0, Math.min(10, Math.round(n * 10) / 10))
const sentences = (p) => p.split(/(?<=[.?!])\s+/)
export const wordCount = (text) => (text ? text.replace(/\[\d\]/g, '').trim().split(/\s+/).filter(Boolean).length : 0)
const markers = (text) => [...new Set([...(text || '').matchAll(/\[(\d)\]/g)].map((m) => +m[1]))]

// Default settings reproduce the original draft exactly, so nothing changes until a user re-runs.
export function composeDraft(deal, lang, L, settings, extra = '') {
  if (!deal.draft) return null
  const s = normSettings(settings)
  const paras = fill(L(deal.draft.body), deal, lang).split('\n\n')
  const greeting = paras[0]
  const signoff = paras[paras.length - 1]
  let middle = paras.slice(1, -1)
  if (!s.ask) middle = middle.map((p) => sentences(p).filter((x) => !x.trim().endsWith('?')).join(' ')).filter((p) => p.trim())
  if (s.length === 'short') middle = middle.filter((p) => /\[\d\]/.test(p) || p.includes('?'))
  if (s.length === 'long' && extra) middle = [...middle, extra]
  let text = [greeting, ...middle, signoff].join('\n\n')
  if (!s.cite) text = text.replace(/\s?\[\d\]/g, '')
  return text
}

// One record per tool call, as the MCP server would log it.
export function buildTrace(deal, { settings, text, status, fields, L, lang }) {
  const next = deal.patch.find((p) => p.id === 'next')
  const conflicts = deal.patch.filter((p) => p.conflict).length
  const words = wordCount(text)
  const decision = status === 'approved' ? 'ok' : status === 'rejected' ? 'rejected' : 'waiting'
  return [
    { tool: 'get_deals_batch', status: 'ok', ms: 380, args: { filter: 'idle_days >= 5', limit: 50, include: ['account', 'contacts', 'activities'] }, result: { deals: 5, api_calls: 1, cache_ttl: '15m', per_user_cache: true } },
    { tool: 'get_context', status: 'ok', ms: 220 + deal.lines.length * 30, args: { deal_id: deal.id, sources: [deal.source.type, ...(deal.lines.some((l) => l.kind === 'email') ? ['email'] : [])] }, result: { lines: deal.lines.length, source: L(deal.source.label) } },
    { tool: 'dnc_guard', status: deal.dnc ? 'blocked' : 'ok', ms: 90, args: { contact: deal.contact.email, channels: ['email', 'sms', 'phone'] }, result: { allowed: !deal.dnc, reason: deal.dnc ? L(deal.dnc) : null } },
    { tool: 'extract_commitments', status: 'ok', ms: 640, args: { deal_id: deal.id }, result: { next_step: next?.to ? L(next.to) : null, date: deal.due != null ? longDate(lang, deal.due) : null, pain_line: deal.pain, map_line: deal.map, conflicts } },
    deal.draft
      ? { tool: 'draft_followup', status: 'ok', ms: 900 + words * 8, args: { ...normSettings(settings), max_words: LENGTHS[normSettings(settings).length] }, result: { words, citations: markers(text).length, subject: L(deal.draft.subject) } }
      : { tool: 'draft_followup', status: 'skipped', ms: 0, args: { deal_id: deal.id }, result: { reason: 'dnc_guard: contact opted out' } },
    { tool: 'preview_and_approve', status: decision, ms: 0, args: { fields, email: Boolean(deal.draft) }, result: { status: status || 'waiting_for_rep' } },
  ]
}

const msg = (k, p = {}, extra = {}) => ({ k, p, ...extra })

// Rule-based judge. Returns per-criterion scores plus a structured verdict (i18n keys + params).
export function evaluate(deal, { text, settings, choices, explicit, edited, lang, L, trace }) {
  const s = normSettings(settings)
  const scores = {}
  const notes = {}
  const strengths = []
  const issues = []
  const recs = []
  const hasDraft = Boolean(deal.draft) && text != null

  // 1. Grounding: every buyer fact in the draft keeps its citation; every patch row has a source line.
  {
    const n = []
    strengths.push(msg('ev.s.patchSourced', { n: deal.patch.length }))
    if (!hasDraft) {
      scores.grounding = 10
      n.push(msg('ev.n.noDraft'))
    } else {
      const cites = deal.draft.cites
      const found = markers(text)
      const valid = found.filter((x) => x >= 1 && x <= cites.length)
      const invalid = found.filter((x) => x < 1 || x > cites.length)
      const missing = cites.map((id, i) => ({ id, n: i + 1 })).filter((c) => !valid.includes(c.n))
      scores.grounding = clamp((10 * valid.length) / cites.length - 2 * invalid.length)
      n.push(msg('ev.n.cites', { ok: valid.length, total: cites.length }))
      missing.forEach((c) => {
        const ln = lineById(deal, c.id)
        issues.push(msg('ev.i.missingCite', { n: c.n, who: ln.who }, { step: 'draft_followup', crit: 'grounding' }))
      })
      invalid.forEach((x) => issues.push(msg('ev.i.badCite', { n: x }, { step: 'draft_followup', crit: 'grounding' })))
      if (missing.length || invalid.length) {
        if (!s.cite) recs.push(msg('ev.r.citeOn', {}, { fix: { cite: true } }))
        else if (edited) recs.push(msg('ev.r.restoreEdit'))
        else if (!s.ask) recs.push(msg('ev.r.askOn', {}, { fix: { ask: true } }))
      } else strengths.push(msg('ev.s.allCited', { n: cites.length }))
    }
    notes.grounding = n
  }

  // 2. Completeness: next step + date captured, draft asks for the next step and names the agreed date.
  {
    const checks = []
    checks.push(['next', deal.patch.some((p) => p.id === 'next')])
    const date = deal.patch.find((p) => p.id === 'date')
    if (date) checks.push(['date', !date.conflict || choices[date.id] != null])
    if (hasDraft) {
      checks.push(['ask', text.includes('?')])
      if (deal.due != null) checks.push(['named', text.includes(longDate(lang, deal.due)) || (deal.due2 != null && text.includes(longDate(lang, deal.due2)))])
    }
    const ok = checks.filter((c) => c[1]).length
    scores.completeness = clamp((10 * ok) / checks.length)
    notes.completeness = [msg('ev.n.checks', { ok, total: checks.length })]
    checks.filter((c) => !c[1]).forEach(([k]) => {
      issues.push(msg(`ev.i.missing_${k}`, {}, { step: k === 'ask' || k === 'named' ? 'draft_followup' : 'extract_commitments', crit: 'completeness' }))
      if (k === 'ask') recs.push(msg('ev.r.askOn', {}, { fix: { ask: true } }))
      if (k === 'named') recs.push(msg('ev.r.nameDate'))
      if (k === 'date') recs.push(msg('ev.r.pickDate'))
    })
    if (ok === checks.length) strengths.push(msg('ev.s.complete'))
  }

  // 3. Tool use: one batched read, DNC checked before drafting, conflicts surfaced instead of guessed.
  {
    let score = 10
    const n = [msg('ev.n.batched')]
    if (deal.dnc) strengths.push(msg('ev.s.dncHeld'))
    else n.push(msg('ev.n.dncClear'))
    const conflict = deal.patch.find((p) => p.conflict)
    if (conflict && !explicit) {
      score -= 1
      issues.push(msg('ev.i.unconfirmed', { field: conflict.field }, { step: 'extract_commitments', crit: 'tools' }))
      recs.push(msg('ev.r.confirmConflict', { field: conflict.field }))
    } else if (conflict) strengths.push(msg('ev.s.conflictConfirmed'))
    const order = trace.map((x) => x.tool)
    if (order.indexOf('dnc_guard') > order.indexOf('draft_followup')) score -= 5
    scores.tools = clamp(score)
    notes.tools = n
  }

  // 4. Instruction following: run settings respected (length, citations, ask).
  {
    if (!hasDraft) {
      scores.instructions = 10
      notes.instructions = [msg('ev.n.noDraft')]
    } else {
      const words = wordCount(text)
      const limit = LENGTHS[s.length]
      let score = 10
      if (words > limit) {
        score -= Math.min(6, Math.ceil((words - limit) / 10))
        issues.push(msg('ev.i.tooLong', { words, limit }, { step: 'draft_followup', crit: 'instructions' }))
        recs.push(msg('ev.r.shorter', {}, { fix: { length: words <= LENGTHS.standard ? 'standard' : 'long' } }))
      }
      if (s.ask !== text.includes('?')) {
        score -= 3
        issues.push(msg(s.ask ? 'ev.i.askMissing' : 'ev.i.askUnwanted', {}, { step: 'draft_followup', crit: 'instructions' }))
      }
      if (s.cite && markers(text).length === 0) score -= 3
      scores.instructions = clamp(score)
      notes.instructions = [msg('ev.n.words', { words, limit })]
      if (score === 10) strengths.push(msg('ev.s.followed', { words, limit }))
    }
  }

  // 5. Efficiency: CRM API calls, tokens, latency.
  {
    const words = wordCount(text)
    const tokensIn = Math.round(deal.lines.reduce((a, l) => a + L(l.text).length, 0) / 4) + 420
    const tokensOut = Math.round((text || '').length / 4)
    const latency = trace.reduce((a, x) => a + x.ms, 0)
    scores.efficiency = clamp(10 - Math.max(0, words - LENGTHS.standard) / 20)
    notes.efficiency = [msg('ev.n.cost', { calls: 1, naive: 4, tin: tokensIn, tout: tokensOut, ms: (latency / 1000).toFixed(1) })]
    if (words > LENGTHS.standard && s.length === 'long' && !edited) recs.push(msg('ev.r.trim', {}, { fix: { length: 'standard' } }))
  }

  const overall = clamp(CRITERIA.reduce((a, k) => a + scores[k], 0) / CRITERIA.length)
  // Merge recommended fixes into one settings patch the UI can apply ("Apply judge feedback").
  const fix = recs.reduce((a, r) => (r.fix ? { ...a, ...r.fix } : a), {})
  const seen = new Set()
  const uniqueRecs = recs.filter((r) => (seen.has(r.k) ? false : seen.add(r.k)))
  return { scores, notes, overall, verdict: { strengths, issues, recs: uniqueRecs }, fix: Object.keys(fix).length ? normSettings({ ...s, ...fix }) : null }
}
