// Typed, rendered view of the sandbox's synthetic deals (English only).
// The site keeps {due}/{due2} placeholders relative to "today"; the server fills them from an
// injected clock so tests are deterministic.
import { DEALS as RAW_DEALS } from './deals.source.js'
import type { Clock } from '../clock.js'

export interface Line {
  id: string
  speaker: string
  /** Call timestamp (mm:ss) or email date (ISO), depending on the source. */
  ts: string
  kind: 'call' | 'email'
  text: string
}

export interface SeedDeal {
  id: string
  company: string
  amount: number
  stage: string
  idleDays: number
  owner: string
  contact: { name: string; title: string; email: string }
  source: { type: 'call' | 'email'; label: string; daysAgo: number }
  /** Reason from the CRM opt-out field, when the contact opted out. */
  optOut: string | null
  lines: Line[]
  /** Dataset annotations: which lines hold the pain and the agreed next step. */
  painLine: string
  mapLine: string
  draft: { subject: string; body: string; cites: string[] } | null
  /** The site's proposed patch rows, used by extract_commitments as the server's suggestion. */
  patch: Array<{ field: string; from: string | null; to: string | null; line: string | null; conflict?: Array<{ line: string; to: string }>; preferred?: number }>
  /** Current CRM values before any write. */
  crm: Record<string, string | null>
}

const DAY = 86_400_000

export function addDaysIso(clock: Clock, n: number): string {
  const d = new Date(clock.now())
  d.setUTCHours(12, 0, 0, 0)
  return new Date(d.getTime() + n * DAY).toISOString().slice(0, 10)
}

/** "December 18": the same long date the site renders into quotes and drafts. */
export function longDateFromIso(iso: string): string {
  return new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`))
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = any

export function loadDeals(clock: Clock): SeedDeal[] {
  return (RAW_DEALS as Raw[]).map((d) => {
    const due = d.due != null ? addDaysIso(clock, d.due) : null
    const due2 = d.due2 != null ? addDaysIso(clock, d.due2) : null
    const fill = (t: string | null | undefined) =>
      (t ?? '')
        .replace(/\{due2\}/g, due2 ? longDateFromIso(due2) : '')
        .replace(/\{due\}/g, due ? longDateFromIso(due) : '')
    const dueIso = (key: string | undefined) => (key === 'due' ? due : key === 'due2' ? due2 : null)
    const lines: Line[] = d.lines.map((l: Raw) => {
      const isEmail = l.kind === 'email' || l.ago != null
      return {
        id: l.id,
        speaker: l.who,
        ts: isEmail ? addDaysIso(clock, -(l.ago ?? 0)) : l.ts,
        kind: isEmail ? 'email' : 'call',
        text: fill(l.text.en),
      }
    })
    const patch = d.patch.map((p: Raw) => ({
      field: p.field,
      from: p.from ? p.from.en : null,
      to: p.to ? p.to.en : p.toDue ? dueIso(p.toDue) : null,
      line: p.line ?? null,
      ...(p.conflict ? { conflict: p.conflict.map((c: Raw) => ({ line: c.line, to: dueIso(c.toDue) })), preferred: p.preferred } : {}),
    }))
    const crm: Record<string, string | null> = { 'Next Step': null, Next_Step_Date__c: null, Pain_Point__c: null }
    for (const p of patch) crm[p.field] = p.from
    return {
      id: d.id,
      company: d.company,
      amount: d.amount,
      stage: d.stage.en,
      idleDays: d.idle,
      owner: d.owner,
      contact: { name: d.contact.name, title: d.contact.title.en, email: d.contact.email },
      source: { type: d.source.type, label: d.source.label.en, daysAgo: d.source.daysAgo },
      optOut: d.dnc ? d.dnc.en : null,
      lines,
      painLine: d.pain,
      mapLine: d.map,
      draft: d.draft ? { subject: d.draft.subject.en, body: fill(d.draft.body.en), cites: [...d.draft.cites] } : null,
      patch,
      crm,
    }
  })
}
