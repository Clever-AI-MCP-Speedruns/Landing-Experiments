/**
 * Clever AI MCP → Google Sheets. Appends every pilot request as a row, in real time.
 *
 * Setup (about 3 minutes):
 *  1. Create a Google Sheet. Extensions → Apps Script. Replace Code.gs with this file. Save.
 *  2. Project Settings (gear) → Script properties → Add property:
 *       WEBHOOK_SECRET = the same long random string you put in GOOGLE_SHEETS_WEBHOOK_SECRET
 *  3. Deploy → New deployment → Select type: Web app
 *       Execute as: Me · Who has access: Anyone → Deploy → authorize → copy the URL ending in /exec
 *  4. Put that URL in GOOGLE_SHEETS_WEBHOOK_URL (Vercel → Project → Settings → Environment Variables,
 *     and .env.local for local dev), then redeploy the site.
 *
 * The site sends: { secret, event, duplicate, columns: [{ key, label }], lead: { key: value } }.
 * Requests without the right secret are rejected, so knowing the URL is not enough to write rows.
 */
const SHEET_NAME = 'Pilot leads'

function doPost(e) {
  let body
  try {
    body = JSON.parse(e.postData.contents)
  } catch (err) {
    return respond({ ok: false, error: 'bad_json' })
  }
  const secret = PropertiesService.getScriptProperties().getProperty('WEBHOOK_SECRET')
  if (!secret) return respond({ ok: false, error: 'secret_not_set' })
  if (body.secret !== secret) return respond({ ok: false, error: 'unauthorized' })
  if (!Array.isArray(body.columns) || !body.lead) return respond({ ok: false, error: 'bad_payload' })

  const lock = LockService.getScriptLock()
  lock.waitLock(10000)
  try {
    const book = SpreadsheetApp.getActiveSpreadsheet()
    const sheet = book.getSheetByName(SHEET_NAME) || book.insertSheet(SHEET_NAME)
    // Values are placed by header label, so a field added later gets a new column at the end
    // instead of shifting the existing ones.
    const labels = body.columns.map((c) => c.label).concat('Repeat request')
    let header = sheet.getLastRow() === 0 ? [] : sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String)
    const missing = labels.filter((l) => header.indexOf(l) === -1)
    if (missing.length) {
      sheet.getRange(1, header.length + 1, 1, missing.length).setValues([missing])
      header = header.concat(missing)
      sheet.setFrozenRows(1)
      sheet.getRange(1, 1, 1, header.length).setFontWeight('bold')
    }
    const values = {}
    body.columns.forEach((c) => { values[c.label] = sanitize(body.lead[c.key]) })
    values['Repeat request'] = body.duplicate ? 'yes' : ''
    sheet.appendRow(header.map((h) => (h in values ? values[h] : '')))
  } finally {
    lock.releaseLock()
  }
  return respond({ ok: true })
}

// Never let submitted text run as a spreadsheet formula.
function sanitize(value) {
  const s = value == null ? '' : String(value)
  return /^[=+\-@]/.test(s) ? "'" + s : s
}

function respond(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON)
}
