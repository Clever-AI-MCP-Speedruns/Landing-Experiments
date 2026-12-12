// /api/pilots
//   POST   public: submit a pilot request          -> 201 received (new or repeat) | 4xx/5xx { error }
//   GET    ?health   public: which backends are configured (booleans only)
//   GET    admin: list leads (Authorization: Bearer ADMIN_TOKEN)
//   PATCH  admin: { id, status, notes? } update one lead
import { HttpError, clientIp, fail, json, rateLimit, readJson, requireAdmin } from '../../server/http.js'
import { STATUSES, normalizeLead } from '../../server/leads.js'
import { adminDb, config, insertLead, sendToSheets } from '../../server/store.js'

export async function POST(request) {
  try {
    rateLimit(`lead:${clientIp(request)}`, 6, 10 * 60_000)
    const body = await readJson(request)

    // Bots: a filled honeypot, or no proof the form was open for 1.5s. Same answer as a real lead,
    // so the bot learns nothing, and nothing is stored (logged, in case a fast autofill is a person).
    if (body.website || !(Number.isFinite(body.elapsed) && body.elapsed >= 1500)) {
      console.info('[pilots] dropped as bot:', body.website ? 'honeypot' : `elapsed=${body.elapsed}`)
      return json(201, { ok: true, status: 'received' })
    }

    const lead = normalizeLead(body)
    const cfg = config()
    if (!cfg.storage && !cfg.sheets) throw new HttpError(503, 'not_configured')

    let status = 'created'
    if (cfg.storage) {
      try {
        status = await insertLead(lead)
      } catch (err) {
        console.error('[pilots]', err.message)
        throw new HttpError(502, 'storage_failed')
      }
    }

    // A repeat request is still worth a row in the sheet (the team sees the follow-up interest).
    if (cfg.sheets) {
      try {
        await sendToSheets(lead, status)
      } catch (err) {
        console.error('[pilots] sheets webhook:', err.message)
        if (!cfg.storage) throw new HttpError(502, 'storage_failed')
      }
    }

    // New and repeat requests get the same answer, so the endpoint can't be used to check who applied.
    // The repeat flag stays internal (the sheet row and logs).
    return json(201, { ok: true, status: 'received' })
  } catch (err) {
    return fail(err)
  }
}

export async function GET(request) {
  try {
    const params = new URL(request.url).searchParams
    if (params.has('health')) {
      const c = config()
      return json(200, { ok: true, storage: c.storage, admin: c.admin, sheets: c.sheets })
    }
    requireAdmin(request)
    const db = adminDb()
    if (!db) throw new HttpError(503, 'admin_not_configured')
    const limit = Math.min(1000, Math.max(1, Number(params.get('limit')) || 500))
    let q = db.from('pilot_leads').select('*', { count: 'exact' }).order('created_at', { ascending: false }).limit(limit)
    const status = params.get('status')
    if (status && STATUSES.includes(status)) q = q.eq('status', status)
    const { data, error, count } = await q
    if (error) {
      console.error('[pilots] list:', error.message)
      throw new HttpError(502, 'storage_failed')
    }
    return json(200, { ok: true, total: count ?? data.length, leads: data })
  } catch (err) {
    return fail(err)
  }
}

export async function PATCH(request) {
  try {
    requireAdmin(request)
    const db = adminDb()
    if (!db) throw new HttpError(503, 'admin_not_configured')
    const body = await readJson(request)
    if (typeof body.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.id)) throw new HttpError(422, 'invalid_id', { field: 'id' })
    const patch = {}
    if (body.status != null) {
      if (!STATUSES.includes(body.status)) throw new HttpError(422, 'invalid_status', { field: 'status' })
      patch.status = body.status
    }
    if (body.notes !== undefined) patch.notes = body.notes == null ? null : String(body.notes).slice(0, 2000)
    if (!Object.keys(patch).length) throw new HttpError(422, 'nothing_to_update')
    const { data, error } = await db.from('pilot_leads').update(patch).eq('id', body.id).select().maybeSingle()
    if (error) {
      console.error('[pilots] update:', error.message)
      throw new HttpError(502, 'storage_failed')
    }
    if (!data) throw new HttpError(404, 'not_found')
    return json(200, { ok: true, lead: data })
  } catch (err) {
    return fail(err)
  }
}
