import { useCallback, useEffect, useReducer } from 'react'
import { DEALS } from '../data/deals.js'

import { SANDBOX_KEY as KEY } from './storage.js'
import { CRITERIA, normSettings } from './evaluate.js'
import { CRITICS } from './agents/policies.js'
const IDS = new Set(DEALS.map((d) => d.id))

function seed() {
  const now = Date.now()
  const audit = [{ id: 'a0', ts: now - 60000, actor: 'system', type: 'session', params: { n: DEALS.length } }]
  DEALS.filter((d) => d.dnc).forEach((d, i) => audit.push({ id: `a-dnc-${i}`, ts: now - 55000, actor: 'system', type: 'blocked_dnc', dealId: d.id }))
  return { status: {}, edits: {}, choices: {}, runs: {}, reviews: {}, audit }
}

const STATUSES = new Set(['approved', 'rejected'])
const TYPES = new Set(['session', 'blocked_dnc', 'approved', 'approved_patch', 'edited', 'edit_cleared', 'rejected', 'reopened', 'conflict', 'evaluated', 'reviewed'])
const MAX_AUDIT = 200
const MAX_RUNS = 2
const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o)
const pick = (obj, ok) => Object.fromEntries(Object.entries(isObj(obj) ? obj : {}).filter(([k, v]) => IDS.has(k) && ok(v)))
const isScore = (n) => typeof n === 'number' && n >= 0 && n <= 10
// A stored run: the settings it used, per-criterion scores, overall score and the judge's verdict.
const validRun = (r) => isObj(r) && typeof r.id === 'string' && typeof r.ts === 'number' && isScore(r.overall) && isObj(r.scores) && CRITERIA.every((k) => isScore(r.scores[k]))
const cleanRun = (r) => ({ id: r.id, ts: r.ts, label: r.label === 'B' ? 'B' : 'A', settings: normSettings(r.settings), overall: r.overall, scores: Object.fromEntries(CRITERIA.map((k) => [k, r.scores[k]])), verdict: isObj(r.verdict) ? r.verdict : null })
// A stored multi-round review. Everything the timeline and the verdict card render is checked, so
// old or hand-edited localStorage can't crash the page; a malformed verdict is dropped, not the rounds.
const isArr = Array.isArray
const validCritique = (c) => isObj(c) && isScore(c.score) && (c.issues == null || isArr(c.issues)) && (c.strengths == null || isArr(c.strengths))
const validRound = (x) => isObj(x) && Number.isInteger(x.n) && isScore(x.overall) && isObj(x.scores) && isObj(x.critiques) &&
  CRITICS.every((c) => isScore(x.scores[c]) && validCritique(x.critiques[c])) && (x.text == null || typeof x.text === 'string')
const validVerdict = (v) => isObj(v) && isScore(v.integrity) && isArr(v.bottlenecks) && isArr(v.options) && v.options.every((o) => isObj(o) && typeof o.id === 'string' && isArr(o.pros) && isArr(o.cons) && isArr(o.metrics)) && (v.checks == null || isArr(v.checks))
const validReview = (r) => isObj(r) && r.v === 1 && typeof r.id === 'string' && isArr(r.rounds) && r.rounds.length > 0 && r.rounds.length <= 8 && r.rounds.every(validRound)
const cleanReview = (r) => ({ ...r, log: isArr(r.log) ? r.log : [], strategist: validVerdict(r.strategist) ? r.strategist : null })
const OPTIONS = Object.fromEntries(DEALS.map((d) => [d.id, Object.fromEntries(d.patch.filter((p) => p.conflict).map((p) => [p.id, p.conflict.length]))]))

// Load saved state, dropping anything that refers to deals that no longer exist.
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY))
    if (s && Array.isArray(s.audit) && s.status && typeof s.status === 'object') {
      return {
        status: pick(s.status, (v) => STATUSES.has(v)),
        edits: pick(s.edits, (v) => typeof v === 'string'),
        choices: Object.fromEntries(Object.entries(pick(s.choices, isObj)).map(([id, c]) => [id, Object.fromEntries(Object.entries(c).filter(([f, i]) => Number.isInteger(i) && i >= 0 && i < (OPTIONS[id][f] ?? 0)))])),
        // runs were added later; older saved state simply has none.
        runs: Object.fromEntries(Object.entries(pick(s.runs, Array.isArray)).map(([id, list]) => [id, list.filter(validRun).slice(-MAX_RUNS).map(cleanRun)])),
        reviews: Object.fromEntries(Object.entries(pick(s.reviews, validReview)).filter(([id, r]) => r.dealId === id).map(([id, r]) => [id, cleanReview(r)])),
        audit: s.audit
          .filter((e, i, all) => isObj(e) && typeof e.id === 'string' && all.findIndex((x) => x?.id === e.id) === i && typeof e.ts === 'number' && TYPES.has(e.type) && (e.actor === 'you' || e.actor === 'system') && (!e.dealId || IDS.has(e.dealId)) && (e.params == null || isObj(e.params)))
          .slice(0, MAX_AUDIT),
      }
    }
  } catch { /* corrupted or unavailable */ }
  return seed()
}

let seq = 0
const entry = (type, dealId, params, actor = 'you') => ({ id: `a${Date.now()}-${++seq}`, ts: Date.now(), actor, type, dealId, params })

function reducer(s, a) {
  switch (a.type) {
    case 'approve':
      return { ...s, status: { ...s.status, [a.id]: 'approved' }, audit: [entry(a.patchOnly ? 'approved_patch' : 'approved', a.id, { n: a.fields.length, fields: a.fields.join(', ') }), ...s.audit].slice(0, MAX_AUDIT) }
    case 'reject':
      return { ...s, status: { ...s.status, [a.id]: 'rejected' }, audit: [entry('rejected', a.id), ...s.audit].slice(0, MAX_AUDIT) }
    case 'reopen': {
      const status = { ...s.status }
      delete status[a.id]
      return { ...s, status, audit: [entry('reopened', a.id), ...s.audit].slice(0, MAX_AUDIT) }
    }
    case 'edit': {
      const had = s.edits[a.id] != null
      if (a.text == null) {
        if (!had) return s
        const edits = { ...s.edits }
        delete edits[a.id]
        return { ...s, edits, audit: [entry('edit_cleared', a.id), ...s.audit].slice(0, MAX_AUDIT) }
      }
      if (s.edits[a.id] === a.text) return s
      return { ...s, edits: { ...s.edits, [a.id]: a.text }, audit: [entry('edited', a.id), ...s.audit].slice(0, MAX_AUDIT) }
    }
    case 'choose':
      if (s.choices[a.id]?.[a.field] === a.index) return s
      return { ...s, choices: { ...s.choices, [a.id]: { ...(s.choices[a.id] || {}), [a.field]: a.index } }, audit: [entry('conflict', a.id, { field: a.name || a.field, line: a.line }), ...s.audit].slice(0, MAX_AUDIT) }
    case 'run': {
      const prev = s.runs[a.id] || []
      const run = { id: `r${Date.now()}-${++seq}`, ts: Date.now(), settings: normSettings(a.settings), overall: a.overall, scores: a.scores, verdict: a.verdict }
      // Keep the last two runs so they compare as A (older) and B (newer).
      const kept = [...prev, run].slice(-MAX_RUNS).map((r, i, all) => ({ ...r, label: all.length === 2 && i === 1 ? 'B' : 'A' }))
      return { ...s, runs: { ...s.runs, [a.id]: kept }, audit: [entry('evaluated', a.id, { score: a.overall.toFixed(1), label: kept[kept.length - 1].label }), ...s.audit].slice(0, MAX_AUDIT) }
    }
    case 'review': {
      const last = a.session.rounds[a.session.rounds.length - 1]
      return { ...s, reviews: { ...s.reviews, [a.id]: a.session }, audit: [entry('reviewed', a.id, { rounds: a.session.rounds.length, score: last.overall.toFixed(1), engine: a.session.engine }), ...s.audit].slice(0, MAX_AUDIT) }
    }
    case 'reset':
      return seed()
    default:
      return s
  }
}

export function useSandbox() {
  const [state, dispatch] = useReducer(reducer, undefined, load)
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* ignore */ } }, [state])
  const act = useCallback((type, payload = {}) => dispatch({ type, ...payload }), [])
  return [state, act]
}
