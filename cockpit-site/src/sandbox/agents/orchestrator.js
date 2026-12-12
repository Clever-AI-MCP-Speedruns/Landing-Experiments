// Multi-round evaluation orchestrator. Same code in the browser (sandbox UI), on the server
// (/api/agents "session") and in scripts/eval-rounds.mjs. The executor decides who the agents
// are: rule-based functions or Claude calls.
//
//   Round 1  audit    four critics score the draft in parallel and list issues
//   Revise            the reviser turns the fixable issues into a new draft
//   Round 2+ recheck  the same critics score the revision; deltas are recorded
//   ...until the policy's pass bar is met, nothing fixable is left, or the round limit
//   Judge             ProductStrategistJudge reads every round and proposes three strategies;
//                     continueWithStrategy() runs the next rounds under the one the user picks.
import { CRITICS, MAX_ROUNDS, MAX_TOTAL_ROUNDS, policyOf, round1, weighted } from './policies.js'

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())

export function newSession({ dealId, engine, model = null, start = 'current' }) {
  return { v: 1, id: `ev-${Date.now().toString(36)}`, dealId, engine, model, start, startedAt: new Date().toISOString(), finishedAt: null, policyPath: [], rounds: [], stop: null, strategist: null, log: [] }
}

const passed = (round, policy) => {
  const p = policyOf(policy)
  const open = CRITICS.some((c) => (round.critiques[c]?.issues || []).some((i) => i.sev === 'high'))
  return round.overall >= p.target && CRITICS.every((c) => round.scores[c] >= p.floor) && !open
}

const humanLeft = (round) => CRITICS.some((c) => (round.critiques[c]?.issues || []).some((i) => i.human && i.sev !== 'info'))

/**
 * Runs rounds until a stop condition and then ProductStrategistJudge.
 * Mutates and returns `session`; `onEvent(type, data, session)` fires after every step.
 */
export async function runRounds(session, { executor, ctx, text, settings, edited = false, policy = 'balanced', maxRounds = MAX_ROUNDS, revision = null, onEvent = () => {} }) {
  const t0 = now()
  const emit = (type, data = {}) => {
    session.log.push({ t: Math.round(now() - t0), type, ...data })
    onEvent(type, data, session)
  }
  const pol = policyOf(policy)
  session.policyPath.push(pol.id)
  session.stop = null
  session.strategist = null
  let pending = revision

  for (let i = 0; i < maxRounds; i++) {
    const n = session.rounds.length + 1
    emit('round_start', { n, policy: pol.id })
    // Critics run in parallel: each sees the same draft and none sees another's verdict.
    const results = await Promise.all(CRITICS.map(async (c) => {
      emit('critic_start', { n, critic: c })
      const s = now()
      const out = await executor.critic(c, { ctx, text, settings, edited, policy: pol, round: n })
      const r = { ...out, score: Math.max(0, Math.min(10, round1(Number(out.score) || 0))), ms: Math.round(now() - s) }
      emit('critic_done', { n, critic: c, score: r.score })
      return [c, r]
    }))
    const critiques = Object.fromEntries(results)
    const scores = Object.fromEntries(CRITICS.map((c) => [c, critiques[c].score]))
    const prev = session.rounds[session.rounds.length - 1]
    const overall = weighted(scores, pol)
    const round = {
      n,
      kind: n === 1 ? 'audit' : 'recheck',
      policy: pol.id,
      text,
      settings,
      edited,
      critiques,
      scores,
      overall,
      delta: prev ? round1(overall - prev.overall) : null,
      deltas: prev ? Object.fromEntries(CRITICS.map((c) => [c, round1(scores[c] - prev.scores[c])])) : null,
      revision: pending,
    }
    session.rounds.push(round)
    emit('round_done', { n, overall, scores })

    if (passed(round, pol)) { session.stop = { k: 'rk.stop.target', p: { target: pol.target } }; break }
    if (prev && prev.policy === pol.id && overall <= prev.overall) { session.stop = { k: 'rk.stop.plateau' }; break }
    if (i === maxRounds - 1 || session.rounds.length >= MAX_TOTAL_ROUNDS) { session.stop = { k: 'rk.stop.max', p: { n: session.rounds.length } }; break }

    emit('revise_start', { n })
    const rev = await executor.revise({ ctx, text, settings, edited, critiques, policy: pol, round: n })
    if (!rev || rev.text == null || (rev.text === text && !rev.changes?.length)) {
      session.stop = humanLeft(round) ? { k: 'rk.stop.human' } : { k: 'rk.stop.plateau' }
      emit('revise_done', { n, changed: false })
      break
    }
    emit('revise_done', { n, changed: true, changes: rev.changes?.length || 0 })
    pending = { changes: rev.changes || [], from: n }
    text = rev.text
    settings = rev.settings || settings
    edited = Boolean(rev.edited)
  }

  emit('judge_start', {})
  session.strategist = await executor.strategist({ ctx, session, policy: pol })
  session.finishedAt = new Date().toISOString()
  emit('judge_done', { integrity: session.strategist?.integrity })
  return session
}

/** Applies the chosen strategy to the last draft, then runs up to two more rounds and a new verdict. */
export async function continueWithStrategy(session, strategyId, { executor, ctx, onEvent }) {
  const last = session.rounds[session.rounds.length - 1]
  const pol = policyOf(strategyId)
  const rev = await executor.adopt({ ctx, text: last.text, settings: last.settings, edited: last.edited, critiques: last.critiques, policy: pol })
  const room = Math.max(1, Math.min(2, MAX_TOTAL_ROUNDS - session.rounds.length))
  return runRounds(session, {
    executor,
    ctx,
    text: rev?.text ?? last.text,
    settings: rev?.settings || last.settings,
    edited: Boolean(rev?.edited),
    policy: pol.id,
    maxRounds: room,
    revision: { changes: rev?.changes || [], from: last.n, strategy: pol.id },
    onEvent,
  })
}

// Compact history for a judge that only needs scores and the headline issues.
export function historyDigest(session, say = (msg) => msg.text || msg.k) {
  return session.rounds.map((r) => ({
    n: r.n,
    policy: r.policy,
    overall: r.overall,
    scores: r.scores,
    changes: (r.revision?.changes || []).map(say).slice(0, 6),
    issues: CRITICS.flatMap((c) => (r.critiques[c]?.issues || []).filter((i) => i.sev !== 'info').map((i) => `${c}/${i.sev}: ${say(i)}`)).slice(0, 10),
  }))
}
