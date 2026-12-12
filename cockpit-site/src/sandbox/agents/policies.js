// Evaluation policies. "balanced" runs first; ProductStrategistJudge proposes the other three
// as strategic directions, and the one the user picks drives the next round:
// the critics' weights, the pass bar and the draft settings the reviser starts from.

export const CRITICS = ['accuracy', 'completeness', 'clarity', 'safety']

export const POLICIES = {
  balanced: {
    id: 'balanced',
    weights: { accuracy: 1, completeness: 1, clarity: 1, safety: 1 },
    target: 8.5,
    floor: 7, // every critic must be at least this for a pass
    settings: null,
  },
  // B2B Enterprise: RevOps buys it, security signs off. Accuracy and safety weigh most.
  enterprise: {
    id: 'enterprise',
    weights: { accuracy: 1.4, completeness: 1, clarity: 0.7, safety: 1.6 },
    target: 9,
    floor: 8,
    settings: { cite: true, ask: true, length: 'standard' },
    strictConflicts: true,
  },
  // Self-serve PLG: a rep installs it alone. Clarity and speed to a sendable draft weigh most.
  selfserve: {
    id: 'selfserve',
    weights: { accuracy: 1, completeness: 0.9, clarity: 1.6, safety: 1 },
    target: 8.5,
    floor: 7,
    settings: { cite: true, ask: true, length: 'short' },
  },
  // Narrow wedge: post-call follow-up only. Completeness of the agreed next step weighs most.
  wedge: {
    id: 'wedge',
    weights: { accuracy: 1.1, completeness: 1.5, clarity: 1, safety: 1 },
    target: 8.5,
    floor: 7,
    settings: { cite: true, ask: true, length: 'standard' },
  },
}

export const STRATEGIES = ['enterprise', 'selfserve', 'wedge']
export const MAX_ROUNDS = 3
export const MAX_TOTAL_ROUNDS = 7

export const policyOf = (p) => POLICIES[typeof p === 'string' ? p : p?.id] || POLICIES.balanced

export const round1 = (n) => Math.round(n * 10) / 10
export const clamp10 = (n) => Math.max(0, Math.min(10, round1(n)))

export function weighted(scores, policy) {
  const w = policyOf(policy).weights
  let sum = 0
  let total = 0
  for (const c of CRITICS) {
    if (typeof scores[c] !== 'number') continue
    sum += scores[c] * w[c]
    total += w[c]
  }
  return total ? clamp10(sum / total) : 0
}
