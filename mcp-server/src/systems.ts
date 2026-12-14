// In-memory stand-ins for the customer's systems: a CRM and the rep's mailbox.
// No real CRM, mail or credentials. Both count their API calls so the batching claim is testable.
import type { Clock } from './clock.js'
import { consumeReceipt, type WriteReceipt } from './approvals.js'
import type { Line, SeedDeal } from './data/deals.js'

export interface CrmDealRecord {
  id: string
  company: string
  amount: number
  stage: string
  idleDays: number
  owner: string
  contact: { name: string; title: string; email: string; optOut: string | null }
  fields: Record<string, string | null>
  /** Related activities: the call transcript and email lines. */
  activities: { source: { type: string; label: string; daysAgo: number }; lines: Line[] }
}

export class FakeCrm {
  /** Every call that would count against the Salesforce API limit. */
  apiCalls = { query: 0, reread: 0, write: 0 }
  private records = new Map<string, CrmDealRecord>()

  constructor(seed: SeedDeal[]) {
    for (const d of seed) {
      this.records.set(d.id, {
        id: d.id,
        company: d.company,
        amount: d.amount,
        stage: d.stage,
        idleDays: d.idleDays,
        owner: d.owner,
        contact: { ...d.contact, optOut: d.optOut },
        fields: { ...d.crm },
        activities: { source: d.source, lines: d.lines.map((l) => ({ ...l })) },
      })
    }
  }

  /** One SOQL query with related records (account, contacts, activities): one API call for the whole pipeline. */
  queryDealsWithRelated(): CrmDealRecord[] {
    this.apiCalls.query++
    return [...this.records.values()].map((r) => structuredClone(r))
  }

  /** Re-read only the fields about to change, right before a write. */
  readFields(dealId: string, fields: string[]): Record<string, string | null> {
    this.apiCalls.reread++
    const r = this.records.get(dealId)
    if (!r) return {}
    return Object.fromEntries(fields.map((f) => [f, r.fields[f] ?? null]))
  }

  /** Re-read the contact's opt-out flag, right before a write (a STOP may have been entered since the cached read). */
  readOptOut(dealId: string): string | null {
    // Not counted separately: it comes back in the same single-record read as readFields (one API call).
    return this.records.get(dealId)?.contact.optOut ?? null
  }

  /** Test/demo hook: mark a contact as opted out in the CRM. */
  setOptOut(dealId: string, reason: string | null) {
    const r = this.records.get(dealId)
    if (r) r.contact.optOut = reason
  }

  /** The only way to change a field. Needs a receipt from ApprovalTokens.redeem and writes exactly what it approved, all at once. */
  applyApprovedPatch(receipt: WriteReceipt): Record<string, string> {
    const bundle = consumeReceipt(receipt, 'crm')
    const r = this.records.get(bundle.dealId)
    if (!r) throw new Error(`unknown deal ${bundle.dealId}`)
    this.apiCalls.write++
    Object.assign(r.fields, bundle.fields)
    return { ...bundle.fields }
  }

  /** Simulates someone editing the record in Salesforce directly (tests use this for the stale-field check). */
  simulateExternalEdit(dealId: string, field: string, value: string | null) {
    const r = this.records.get(dealId)
    if (r) r.fields[field] = value
  }

  /** Test/inspection helper; not exposed as a tool and not counted as an API call. */
  peek(dealId: string) {
    const r = this.records.get(dealId)
    return r ? structuredClone(r.fields) : undefined
  }
}

export interface MailDraft {
  id: string
  owner: string
  to: string
  subject: string
  body: string
  savedAt: string
}

/**
 * The rep's mailbox, with draft scope only. There is deliberately no send method: the wedge
 * saves the approved follow-up to Drafts and the rep sends it from their own mail client.
 */
export class FakeMailbox {
  private drafts: MailDraft[] = []

  constructor(private clock: Clock) {}

  saveApprovedDraft(receipt: WriteReceipt): MailDraft | null {
    const bundle = consumeReceipt(receipt, 'mailbox')
    if (!bundle.draft) return null
    const d: MailDraft = {
      id: `draft_${this.drafts.length + 1}`,
      owner: bundle.user,
      ...bundle.draft,
      savedAt: new Date(this.clock.now()).toISOString(),
    }
    this.drafts.push(d)
    return { ...d }
  }

  listDrafts(owner: string): MailDraft[] {
    return this.drafts.filter((d) => d.owner === owner).map((d) => ({ ...d }))
  }
}
