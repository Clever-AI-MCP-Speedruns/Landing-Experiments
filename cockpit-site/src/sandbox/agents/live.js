// Live executor: every agent is one call to /api/agents, which runs it on Claude.
// The orchestrator is the same one the rule-based agents use, so rounds, deltas, stop rules and
// the timeline behave identically; only who writes the verdicts changes.
import { CRITICS } from './policies.js'
import { historyDigest } from './orchestrator.js'

export class AgentError extends Error {
  constructor(code, status) {
    super(code)
    this.code = code
    this.status = status
  }
}

const TOKEN_KEY = 'cai.adminToken' // set by the admin page, sessionStorage only
const adminToken = () => { try { return sessionStorage.getItem(TOKEN_KEY) || '' } catch { return '' } }
export const hasAdminToken = () => Boolean(adminToken())

async function post(body, signal) {
  let res
  const headers = { 'content-type': 'application/json' }
  if (adminToken()) headers.authorization = `Bearer ${adminToken()}`
  try {
    res = await fetch('/api/agents', { method: 'POST', headers, body: JSON.stringify(body), signal })
  } catch (err) {
    if (err?.name === 'AbortError') throw new AgentError('aborted', 0)
    throw new AgentError('network', 0)
  }
  const data = await res.json().catch(() => ({}))
  if (res.status === 401) { try { sessionStorage.removeItem(TOKEN_KEY) } catch { /* ignore */ } }
  if (!res.ok || !data.ok) throw new AgentError(data.error || 'server_error', res.status)
  return data.result
}

// Fetched once per page load: it only says whether the server has a key and who may use it.
// A failed probe isn't cached, so a cold-start blip doesn't switch live agents off until reload.
let status = null
export function liveStatus() {
  status ??= fetch('/api/agents', { signal: AbortSignal.timeout(10_000) })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`status ${r.status}`))))
    .catch(() => { status = null; return { live: false, unreachable: true } })
  return status
}

// Only what the server needs: it rebuilds the deal context from its own data.
const slimCritiques = (critiques) => Object.fromEntries(CRITICS.map((c) => [c, { issues: (critiques?.[c]?.issues || []).map((i) => ({ sev: i.sev, text: i.text, human: i.human })) }]))

export function liveExecutor({ dealId, lang, explicit, say, signal }) {
  const base = { dealId, lang, explicit }
  // Rule-based critiques carry i18n keys; the server wants plain text.
  const asText = (critiques) => Object.fromEntries(CRITICS.map((c) => [c, { issues: (critiques?.[c]?.issues || []).map((i) => ({ ...i, text: i.text ?? say(i) })) }]))
  return {
    engine: 'live',
    critic: (critic, { text, settings, policy }) => post({ ...base, role: 'critic', critic, text, settings, policy: policy.id }, signal),
    revise: ({ text, settings, critiques, policy }) => post({ ...base, role: 'revise', text, settings, critiques: slimCritiques(asText(critiques)), policy: policy.id }, signal),
    adopt: ({ text, settings, critiques, policy }) => post({ ...base, role: 'adopt', text, settings, critiques: slimCritiques(asText(critiques)), policy: policy.id }, signal),
    strategist: ({ session, policy }) => post({ ...base, role: 'strategist', policy: policy.id, history: historyDigest(session, say) }, signal),
  }
}
