// GET /api/pilots/export?format=csv|xlsx  (Authorization: Bearer ADMIN_TOKEN)
// Downloads every pilot lead as a file for Excel or Google Sheets (File → Import).
import { HttpError, fail, requireAdmin } from '../../server/http.js'
import { COLUMNS, cellValue, toCsv } from '../../server/leads.js'
import { adminDb } from '../../server/store.js'
import { buildXlsx } from '../../server/xlsx.js'

const PAGE = 1000

async function allLeads(db) {
  const rows = []
  for (let from = 0; from < 50_000; from += PAGE) {
    const { data, error } = await db.from('pilot_leads').select('*').order('created_at', { ascending: false }).range(from, from + PAGE - 1)
    if (error) {
      console.error('[pilots/export]', error.message)
      throw new HttpError(502, 'storage_failed')
    }
    rows.push(...data)
    if (data.length < PAGE) break
  }
  return rows
}

export async function GET(request) {
  try {
    requireAdmin(request)
    const db = adminDb()
    if (!db) throw new HttpError(503, 'admin_not_configured')
    const format = new URL(request.url).searchParams.get('format') === 'xlsx' ? 'xlsx' : 'csv'
    const rows = await allLeads(db)
    const stamp = new Date().toISOString().slice(0, 10)
    const headers = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-total-count': String(rows.length) }

    if (format === 'xlsx') {
      const file = buildXlsx('Pilot leads', COLUMNS.map(([, label]) => label), rows.map((r) => COLUMNS.map(([k]) => cellValue(r, k))))
      return new Response(file, {
        headers: {
          ...headers,
          'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'content-disposition': `attachment; filename="pilot-leads-${stamp}.xlsx"`,
        },
      })
    }
    return new Response(toCsv(rows), {
      headers: {
        ...headers,
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="pilot-leads-${stamp}.csv"`,
      },
    })
  } catch (err) {
    return fail(err)
  }
}
