// /api/agents: the live (Claude) side of the multi-round evaluation.
//   GET  ?health                         -> { live, model }
//   POST { role: 'critic', critic, ... }  -> one critic's verdict
//   POST { role: 'revise' | 'adopt', ... } -> a revised draft
//   POST { role: 'strategist', history }  -> ProductStrategistJudge's verdict
// The browser orchestrates the rounds (src/sandbox/agents/orchestrator.js) and calls these one by
// one, so the UI can show each agent finish. Without ANTHROPIC_API_KEY the sandbox uses its
// rule-based agents and never calls this endpoint.
// This is an evaluation harness on the sandbox's synthetic deals, not part of the product's data
// path. It spends the server's Anthropic credits, so calls need the ADMIN_TOKEN bearer unless
// AGENTS_PUBLIC=true opts into public use (then only the per-IP hourly limit applies).
import { HttpError, clientIp, fail, json, rateLimit, readJson, requireAdmin } from '../server/http.js'
import { MODEL, ProductStrategistJudge, critic, findDeal, liveEnabled, revise } from '../server/agents.js'
import { STRATEGIES, policyOf } from '../src/sandbox/agents/policies.js'

const isPublic = () => process.env.AGENTS_PUBLIC === 'true'

export async function GET() {
  return json(200, { ok: true, live: liveEnabled(), model: liveEnabled() ? MODEL : null, access: isPublic() ? 'public' : 'admin' })
}

export async function POST(request) {
  try {
    if (!liveEnabled()) throw new HttpError(503, 'live_not_configured')
    if (!isPublic()) requireAdmin(request)
    const perHour = Math.max(1, Number(process.env.AGENT_CALLS_PER_HOUR) || 60)
    rateLimit(`agents:${clientIp(request)}`, perHour, 3600_000)
    const body = await readJson(request, 24_000)
    const deal = findDeal(body.dealId)
    const lang = body.lang === 'ru' ? 'ru' : 'en'
    const policy = policyOf(body.policy).id
    const base = { deal, lang, policy, text: typeof body.text === 'string' ? body.text : '', settings: body.settings, explicit: Boolean(body.explicit) }
    const started = Date.now()
    let out
    switch (body.role) {
      case 'critic':
        out = await critic({ ...base, critic: body.critic })
        break
      case 'revise':
        out = await revise({ ...base, critiques: body.critiques })
        break
      case 'adopt':
        if (!STRATEGIES.includes(body.policy)) throw new HttpError(422, 'unknown_strategy', { field: 'policy' })
        out = await revise({ ...base, critiques: body.critiques, strategy: body.policy })
        break
      case 'strategist':
        out = await ProductStrategistJudge({ ...base, history: Array.isArray(body.history) ? body.history.slice(0, 8) : [] })
        break
      default:
        throw new HttpError(422, 'unknown_role', { field: 'role' })
    }
    return json(200, { ok: true, ms: Date.now() - started, result: out })
  } catch (err) {
    return fail(err)
  }
}
