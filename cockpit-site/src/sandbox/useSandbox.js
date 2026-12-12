import { useCallback, useEffect, useReducer } from 'react'
import { DEALS } from '../data/deals.js'

import { SANDBOX_KEY as KEY } from './storage.js'
const IDS = new Set(DEALS.map((d) => d.id))

function seed() {
  const now = Date.now()
  const audit = [{ id: 'a0', ts: now - 60000, actor: 'system', type: 'session', params: { n: DEALS.length } }]
  DEALS.filter((d) => d.dnc).forEach((d, i) => audit.push({ id: `a-dnc-${i}`, ts: now - 55000, actor: 'system', type: 'blocked_dnc', dealId: d.id }))
  return { status: {}, edits: {}, choices: {}, audit }
}

const STATUSES = new Set(['approved', 'rejected'])
const TYPES = new Set(['session', 'blocked_dnc', 'approved', 'approved_patch', 'edited', 'edit_cleared', 'rejected', 'reopened', 'conflict'])
const MAX_AUDIT = 200
const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o)
const pick = (obj, ok) => Object.fromEntries(Object.entries(isObj(obj) ? obj : {}).filter(([k, v]) => IDS.has(k) && ok(v)))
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
