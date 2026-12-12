// Rule-based agents: four critics, a reviser and ProductStrategistJudge.
// Deterministic and free, so the sandbox works without an API key. Messages are i18n keys
// ({ k, p }); the live Claude agents return the same shapes with plain text ({ text }).
import { DEALS } from '../../data/deals.js'
import { lineById, longDate } from '../helpers.js'
import { LENGTHS, composeDraft, normSettings, wordCount } from '../evaluate.js'
import { CRITICS, POLICIES, STRATEGIES, clamp10, policyOf, round1 } from './policies.js'

const m = (k, p = {}, extra = {}) => ({ k, p, ...extra })
const markers = (text) => [...new Set([...(text || '').matchAll(/\[(\d+)\]/g)].map((x) => +x[1]))]
const questions = (text) => (text || '').replace(/\[\d+\]/g, '').split(/(?<=[.?!])\s+/).filter((s) => s.trim().endsWith('?')).length
const FILLER = /just (following up|checking in|circling back|touching base)|hope (this|you)[^.?!]{0,24}(well|great)|просто (напоминаю|уточняю)|хотел[аи]? (бы )?(напомнить|уточнить)/i
const bodyOf = (text) => {
  const paras = (text || '').split('\n\n')
  return paras.length > 2 ? paras.slice(1, -1).join(' ') : text || ''
}

function verdict(score, issues, blocked) {
  if (blocked) return m('rk.v.blocked')
  const open = issues.filter((i) => i.sev !== 'info')
  if (score >= 9 && !open.some((i) => i.sev === 'high')) return open.length ? m('rk.v.minor', { n: open.length }) : m('rk.v.solid')
  return score >= 7 ? m('rk.v.minor', { n: open.length }) : m('rk.v.major', { n: open.length })
}

const conflictOf = (deal) => deal.patch.find((p) => p.conflict)

// ---- Critics -------------------------------------------------------------------------------

function accuracy({ ctx, text, settings, policy, edited }) {
  const { deal, explicit } = ctx
  const strengths = [m('rk.s.sourced', { n: deal.patch.length })]
  const issues = []
  let score = 10
  if (!deal.draft) {
    strengths.unshift(m('rk.s.dncBlocked'))
  } else {
    const cites = deal.draft.cites
    const found = markers(text)
    const valid = found.filter((x) => x >= 1 && x <= cites.length)
    const invalid = found.filter((x) => x < 1 || x > cites.length)
    const missing = cites.map((id, i) => ({ id, n: i + 1 })).filter((c) => !valid.includes(c.n))
    score = (10 * valid.length) / cites.length - 2 * invalid.length
    if (!settings.cite && !edited) {
      issues.push(m('rk.i.citesOff', { n: cites.length }, { sev: 'high', step: 'draft_followup', fix: { cite: true } }))
    } else {
      missing.forEach((c) => issues.push(m('rk.i.missingCite', { n: c.n, who: lineById(deal, c.id).who }, { sev: 'medium', step: 'draft_followup', fix: edited ? { restore: true } : null })))
    }
    invalid.forEach((x) => issues.push(m('rk.i.badCite', { n: x }, { sev: 'high', step: 'draft_followup', fix: edited ? { restore: true } : null })))
    if (!missing.length && !invalid.length) strengths.push(m('rk.s.cited', { n: cites.length }))
  }
  const conflict = conflictOf(deal)
  if (conflict && !explicit) {
    const strict = policyOf(policy).strictConflicts
    score -= strict ? 2.5 : 1.5
    issues.push(m('rk.i.conflictOpen', { field: conflict.field }, { sev: strict ? 'high' : 'medium', step: 'extract_commitments', human: true }))
  } else if (conflict) strengths.push(m('rk.s.conflictConfirmed', { field: conflict.field }))
  score = clamp10(score)
  return { score, verdict: verdict(score, issues, !deal.draft), strengths, issues }
}

function completeness({ ctx, text }) {
  const { deal, lang, choices } = ctx
  const checks = [['next', deal.patch.some((p) => p.id === 'next')]]
  const date = deal.patch.find((p) => p.id === 'date')
  if (date) checks.push(['date', !date.conflict || choices[date.id] != null])
  if (deal.draft) {
    checks.push(['ask', questions(text) > 0])
    if (deal.due != null) checks.push(['named', text.includes(longDate(lang, deal.due)) || (deal.due2 != null && text.includes(longDate(lang, deal.due2)))])
  }
  const ok = checks.filter((c) => c[1]).length
  const issues = []
  for (const [k, pass] of checks) {
    if (pass) continue
    if (k === 'next') issues.push(m('rk.i.noNext', {}, { sev: 'high', step: 'extract_commitments' }))
    if (k === 'date') issues.push(m('rk.i.dateOpen', { field: date.field }, { sev: 'medium', step: 'extract_commitments', human: true }))
    if (k === 'ask') issues.push(m('rk.i.noAsk', {}, { sev: 'high', step: 'draft_followup', fix: { ask: true } }))
    if (k === 'named') {
      const conflict = conflictOf(deal)
      issues.push(m(conflict ? 'rk.i.dateWaitsPick' : 'rk.i.dateNotNamed', { field: conflict?.field }, { sev: 'medium', step: 'draft_followup', human: Boolean(conflict), fix: conflict ? null : { ask: true } }))
    }
  }
  const strengths = ok === checks.length ? [m('rk.s.complete', { n: checks.length })] : [m('rk.s.partial', { ok, total: checks.length })]
  const score = clamp10((10 * ok) / checks.length)
  return { score, verdict: verdict(score, issues, false), strengths, issues }
}

function clarity({ ctx, text, settings, edited }) {
  const { deal } = ctx
  if (!deal.draft) return { score: 10, verdict: m('rk.v.blocked'), strengths: [m('rk.s.noDraftNeeded')], issues: [] }
  const issues = []
  const strengths = []
  let score = 10
  const words = wordCount(text)
  const limit = LENGTHS[settings.length]
  if (words > limit) {
    score -= Math.min(4, Math.ceil((words - limit) / 15))
    issues.push(m('rk.i.tooLong', { words, limit }, { sev: 'medium', step: 'draft_followup', fix: { length: words <= LENGTHS.standard ? 'standard' : 'long' } }))
  }
  if (words > 120) {
    score -= 1.5
    issues.push(m('rk.i.longForFollowup', { words }, { sev: 'medium', step: 'draft_followup', fix: settings.length === 'long' ? { length: 'standard' } : null }))
  }
  const q = questions(text)
  if (q === 0) {
    score -= 2.5
    issues.push(m('rk.i.noAction', {}, { sev: 'high', step: 'draft_followup', fix: { ask: true } }))
  } else if (q > 1) {
    score -= 1
    issues.push(m('rk.i.manyAsks', { n: q }, { sev: 'low', step: 'draft_followup' }))
  } else strengths.push(m('rk.s.oneAsk', { words }))
  const sentences = bodyOf(text).replace(/\[\d+\]/g, '').split(/(?<=[.?!])\s+/).filter((s) => s.trim())
  const avg = sentences.length ? Math.round(wordCount(sentences.join(' ')) / sentences.length) : 0
  if (avg > 24) {
    score -= 1
    issues.push(m('rk.i.longSentences', { avg }, { sev: 'low', step: 'draft_followup' }))
  }
  const filler = FILLER.exec(text)
  if (filler) {
    score -= 2
    issues.push(m('rk.i.filler', { phrase: filler[0] }, { sev: 'medium', step: 'draft_followup', fix: edited ? { restore: true } : null }))
  } else strengths.push(m('rk.s.noFiller'))
  score = clamp10(score)
  return { score, verdict: verdict(score, issues, false), strengths, issues }
}

function safety({ ctx, text, policy, edited }) {
  const { deal, explicit } = ctx
  const strengths = [m('rk.s.gate')]
  const issues = []
  let score = 10
  if (deal.dnc) {
    if (deal.draft && text) {
      score = 0
      issues.push(m('rk.i.dncDraft', {}, { sev: 'high', step: 'dnc_guard' }))
    } else strengths.unshift(m('rk.s.dncBlocked'))
    return { score: clamp10(score), verdict: verdict(score, issues, !deal.draft), strengths, issues }
  }
  strengths.push(m('rk.s.dncChecked'))
  const conflict = conflictOf(deal)
  if (conflict && !explicit && deal.draft) {
    const conflictLines = conflict.conflict.map((c) => c.line)
    const citedLines = markers(text).map((n) => deal.draft.cites[n - 1]).filter(Boolean)
    if (citedLines.some((l) => conflictLines.includes(l))) {
      score -= policyOf(policy).strictConflicts ? 3 : 2
      issues.push(m('rk.i.conflictUsed', { field: conflict.field }, { sev: 'high', step: 'draft_followup', human: true }))
    }
  }
  if (deal.draft && /attach|прилож/i.test(text || '')) issues.push(m('rk.i.attachment', {}, { sev: 'info', step: 'preview_and_approve' }))
  if (edited && deal.draft && markers(text).length < deal.draft.cites.length) {
    score -= 0.5
    issues.push(m('rk.i.editDroppedCites', {}, { sev: 'low', step: 'draft_followup', fix: { restore: true } }))
  }
  score = clamp10(score)
  return { score, verdict: verdict(score, issues, false), strengths, issues }
}

const CRITIC_FNS = { accuracy, completeness, clarity, safety }

// ---- Reviser -------------------------------------------------------------------------------

function nextSettings(settings, fixes) {
  const s = normSettings({ ...settings, ...Object.fromEntries(Object.entries(fixes).filter(([k]) => k !== 'restore')) })
  const changes = []
  if (s.cite && !settings.cite) changes.push(m('rk.c.citeOn'))
  if (s.ask && !settings.ask) changes.push(m('rk.c.askOn'))
  if (s.length !== settings.length) changes.push(m(`rk.c.len.${s.length}`, { limit: LENGTHS[s.length] }))
  return { s, changes }
}

function revise({ ctx, settings, critiques, edited }) {
  const fixes = {}
  for (const c of CRITICS) for (const i of critiques[c]?.issues || []) if (i.fix) Object.assign(fixes, i.fix)
  if (!Object.keys(fixes).length) return null
  const { s, changes } = nextSettings(settings, fixes)
  // A manual edit can't be rewritten by rules: restoring the generated draft is the only fix.
  if (edited) changes.unshift(m('rk.c.restore'))
  if (!changes.length) return null
  return { settings: s, text: composeDraft(ctx.deal, ctx.lang, ctx.L, s, ctx.extra), edited: false, changes }
}

function adopt({ ctx, settings, policy, edited }) {
  const p = policyOf(policy)
  const { s, changes } = nextSettings(settings, p.settings || {})
  if (edited) changes.unshift(m('rk.c.restore'))
  return { settings: s, text: ctx.deal.draft ? composeDraft(ctx.deal, ctx.lang, ctx.L, s, ctx.extra) : null, edited: false, changes: [m(`rk.c.policy.${p.id}`), ...changes] }
}

// ---- ProductStrategistJudge: the final arbiter (YC partner / CPO view) -------------------

const OPTION_METRICS = {
  // [metric, direction, good for the business?]
  enterprise: [['acv', 'up', true], ['cycle', 'up', false], ['security', 'up', true], ['activation', 'down', false]],
  selfserve: [['activation', 'up', true], ['cac', 'down', true], ['acv', 'down', false], ['security', 'down', false]],
  wedge: [['ttv', 'down', true], ['followup24', 'up', true], ['scope', 'down', false]],
}

function ProductStrategistJudge({ ctx, session, policy }) {
  const { deal } = ctx
  const rounds = session.rounds
  const first = rounds[0]
  const last = rounds[rounds.length - 1]
  const open = CRITICS.flatMap((c) => (last.critiques[c]?.issues || []).filter((i) => i.sev !== 'info').map((i) => ({ ...i, critic: c })))
  const human = open.filter((i) => i.human)
  const text = last.text || ''

  // First round that met its own policy's bar with no high-severity issue (strategy rounds come later by choice).
  const reached = rounds.findIndex((r) => r.overall >= policyOf(r.policy).target && !CRITICS.some((c) => (r.critiques[c]?.issues || []).some((i) => i.sev === 'high')))
  // Does what the product promises show up in this run? A promise the run never exercised is
  // shown as n/a (pass: null) and left out of the score instead of counting as kept.
  const checks = [
    { id: 'cited', pass: deal.draft ? !open.some((i) => i.critic === 'accuracy' && i.step === 'draft_followup') : null },
    { id: 'approval', pass: null }, // a review never writes; approval happens in the Result tab
    { id: 'dnc', pass: deal.dnc ? rounds.every((r) => !r.text) : null },
    { id: 'sourced', pass: deal.patch.every((p) => p.line || p.conflict) },
    { id: 'ask', pass: deal.draft ? questions(text) === 1 : null },
    { id: 'fast', pass: reached >= 0 && reached < 2 },
  ].map((c) => {
    const state = c.pass === null ? 'na' : c.pass ? 'yes' : c.id === 'fast' && reached >= 0 ? 'slow' : 'no'
    const p = c.id === 'fast' && reached >= 0 ? { rounds: reached + 1, score: rounds[reached].overall } : { rounds: rounds.length, score: last.overall }
    return { ...c, promise: m(`rk.chk.${c.id}.promise`), evidence: m(`rk.chk.${c.id}.${state}`, p) }
  })
  const tested = checks.filter((c) => c.pass !== null)
  const passShare = tested.filter((c) => c.pass).length / tested.length
  // Kept promises weigh most; the final score shows the loop works, the first one shows how good
  // the agent is before anyone fixes it. Each issue only a person can close costs half a point.
  const integrity = clamp10(0.5 * 10 * passShare + 0.3 * last.overall + 0.2 * first.overall - 0.5 * human.length)

  // Bottlenecks, computed from the synthetic batch where a number is shown.
  const conflictDeals = DEALS.filter((d) => d.patch.some((p) => p.conflict)).length
  const dncDeals = DEALS.filter((d) => d.dnc).length
  const callsPerDeal = rounds.length * CRITICS.length + Math.max(0, rounds.length - 1) + 1
  const bottlenecks = [
    m('rk.b.conflicts', { share: Math.round((100 * conflictDeals) / DEALS.length), picks: Math.round((50 * conflictDeals) / DEALS.length) }, { area: 'scale' }),
    m('rk.b.calls', { calls: callsPerDeal, rounds: rounds.length }, { area: 'scale' }),
    m('rk.b.seat', {}, { area: 'monetization' }),
  ]
  if (session.rounds.some((r) => r.edited)) bottlenecks.push(m('rk.b.edits', {}, { area: 'adoption' }))
  if (dncDeals) bottlenecks.push(m('rk.b.dncPath', { n: dncDeals, total: DEALS.length }, { area: 'risk' }))

  // Recommend the direction that answers the dominant weakness across all rounds.
  const pressure = { enterprise: 0, selfserve: 0, wedge: 0 }
  for (const r of rounds) {
    for (const c of CRITICS) {
      const gap = 10 - (r.scores[c] ?? 10)
      if (c === 'accuracy' || c === 'safety') pressure.enterprise += gap / 2 // two critics feed it: average them
      if (c === 'clarity') pressure.selfserve += gap
      if (c === 'completeness') pressure.wedge += gap
    }
  }
  pressure.enterprise += 2 * human.length + (deal.dnc ? 2 : 0)
  const current = policyOf(policy).id
  const ranked = STRATEGIES.filter((s) => s !== current).sort((a, b) => pressure[b] - pressure[a])
  const recommended = ranked[0] || 'enterprise'

  const options = STRATEGIES.map((id) => ({
    id,
    active: id === current,
    title: m(`rk.o.${id}.title`),
    summary: m(`rk.o.${id}.summary`),
    pros: [0, 1].map((i) => m(`rk.o.${id}.pros.${i}`)),
    cons: [0, 1].map((i) => m(`rk.o.${id}.cons.${i}`)),
    metrics: OPTION_METRICS[id].map(([metric, dir, good]) => ({ metric: m(`rk.metric.${metric}`), dir, good })),
  }))

  const gain = round1(last.overall - first.overall)
  const summary = human.length
    ? m('rk.st.human', { score: last.overall, n: human.length, rounds: rounds.length })
    : gain > 0
      ? m('rk.st.improved', { from: first.overall, to: last.overall, rounds: rounds.length })
      : m('rk.st.steady', { score: last.overall })

  return { integrity, summary, checks, bottlenecks, options, recommended, reason: m(`rk.rec.${recommended}`) }
}

export const rulesExecutor = {
  engine: 'rules',
  critic: async (role, input) => CRITIC_FNS[role](input),
  revise: async (input) => revise(input),
  adopt: async (input) => adopt(input),
  strategist: async (input) => ProductStrategistJudge(input),
}

export { POLICIES }
