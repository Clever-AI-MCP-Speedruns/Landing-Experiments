// The wedge's domain logic: read deals once, check DNC, pull commitments, draft the follow-up,
// propose a sourced Next Step patch, and write it only with a one-time approval token.
// The MCP layer (mcp.ts) is a thin adapter over this class.
import { randomUUID } from 'node:crypto'
import { ApprovalTokens, type ApprovedBundle } from './approvals.js'
import { AuditLog } from './audit.js'
import { CACHE_TTL_MS, DealContextCache } from './cache.js'
import { verifyQuote, normalize } from './citations.js'
import { systemClock, type Clock } from './clock.js'
import { addDaysIso, loadDeals, longDateFromIso, type Line, type SeedDeal } from './data/deals.js'
import { DncRegistry } from './dnc.js'
import { GuardError } from './errors.js'
import { FakeCrm, FakeMailbox, type CrmDealRecord } from './systems.js'

/** Fields RevOps mapped for the wedge. Anything else is refused. */
export const MAPPED_FIELDS = ['Next Step', 'Next_Step_Date__c'] as const
export type MappedField = (typeof MAPPED_FIELDS)[number]
const NEXT_STEP_MAX = 255 // Salesforce's limit on the standard Next Step field
const BODY_MAX = 5000

export interface FieldInput {
  field: string
  value: string
  source_line_id: string
  quote: string
}

interface ProposedField {
  field: MappedField
  value: string
  from: string | null
  sourceLine: string
  speaker: string
  sourceTs: string
  quote: string
}

interface Draft {
  id: string
  user: string
  dealId: string
  to: string
  subject: string
  body: string
  cites: string[]
  warnings: string[]
  createdAt: number
}

export interface Proposal {
  id: string
  user: string
  dealId: string
  company: string
  contact: { name: string; email: string }
  fields: ProposedField[]
  draft: Draft | null
  warnings: string[]
  status: 'proposed' | 'applied' | 'declined'
  createdAt: number
  /** Set when a person approves: the bundle they saw (after their edits) and what they changed. */
  approved?: { bundle: ApprovedBundle; edited: { fields: string[]; draft: boolean } }
  /** True once the person has been told in Claude that it was saved (not when they approved on the link page). */
  reported?: boolean
}

export interface ApprovalEdits {
  next_step?: string
  draft_subject?: string
  draft_body?: string
}

export class CleverService {
  private seed = new Map<string, SeedDeal>()
  private drafts = new Map<string, Draft>()
  private proposals = new Map<string, Proposal>()

  constructor(
    readonly clock: Clock,
    readonly crm: FakeCrm,
    readonly mailbox: FakeMailbox,
    readonly dnc: DncRegistry,
    readonly cache: DealContextCache,
    readonly tokens: ApprovalTokens,
    readonly audit: AuditLog,
    seed: SeedDeal[],
  ) {
    for (const d of seed) this.seed.set(d.id, d)
  }

  // ---- reads ---------------------------------------------------------------------------

  /** One batched CRM read per user per 15 minutes; every other tool reads from this snapshot. */
  getDealsBatch(user: string, opts: { idle_days_min?: number; limit?: number } = {}) {
    const read = this.cache.get(user)
    const deals = read.deals
      .filter((d) => d.idleDays >= (opts.idle_days_min ?? 0))
      .slice(0, Math.min(opts.limit ?? 50, 200))
      .map((d) => {
        const v = this.dnc.check(d.contact)
        return {
          deal_id: d.id,
          company: d.company,
          amount: d.amount,
          stage: d.stage,
          idle_days: d.idleDays,
          owner: d.owner,
          contact: { name: d.contact.name, title: d.contact.title, email: d.contact.email },
          outreach_allowed: v.allowed,
          source: d.activities.source.label,
          next_step: d.fields['Next Step'],
          next_step_date: d.fields['Next_Step_Date__c'],
        }
      })
    return {
      deals,
      read: {
        cache: read.cache,
        crm_api_calls_for_this_read: read.cache === 'miss' ? 1 : 0,
        crm_api_calls_total: { ...this.crm.apiCalls },
        cache_ttl_minutes: 15,
        per_user_cache: true,
        read_at: new Date(read.readAt).toISOString(),
        expires_at: new Date(read.expiresAt).toISOString(),
      },
    }
  }

  getContext(user: string, dealId: string) {
    const d = this.deal(user, dealId)
    return {
      deal_id: d.id,
      company: d.company,
      source: d.activities.source.label,
      contact: { name: d.contact.name, email: d.contact.email },
      lines: d.activities.lines.map((l) => ({ id: l.id, speaker: l.speaker, ts: l.ts, kind: l.kind, text: l.text })),
    }
  }

  dncGuard(user: string, dealId: string) {
    const d = this.deal(user, dealId)
    const v = this.dnc.check(d.contact)
    if (!v.allowed) {
      this.audit.append({ user, event: 'dnc_blocked', dealId, outcome: 'blocked', detail: { reason: v.reason, source: v.source } })
    }
    return { deal_id: d.id, contact: d.contact.email, channels: ['email', 'sms', 'phone'], allowed: v.allowed, reason: v.reason, source: v.source }
  }

  /**
   * The server runs no model. On synthetic data the commitments come from the dataset's
   * annotations; with real data Claude extracts them and propose_crm_patch verifies the quotes.
   */
  extractCommitments(user: string, dealId: string) {
    const d = this.deal(user, dealId)
    const s = this.seed.get(d.id)!
    const ref = (id: string | null) => {
      const l = id ? d.activities.lines.find((x) => x.id === id) : undefined
      return l ? { source_line_id: l.id, speaker: l.speaker, ts: l.ts, quote: l.text } : null
    }
    const next = s.patch.find((p) => p.field === 'Next Step')
    const date = s.patch.find((p) => p.field === 'Next_Step_Date__c')
    const suggested: FieldInput[] = []
    if (next?.to && next.line) suggested.push({ field: 'Next Step', value: next.to, source_line_id: next.line, quote: ref(next.line)!.quote })
    if (date && !date.conflict && date.to && date.line) suggested.push({ field: 'Next_Step_Date__c', value: date.to, source_line_id: date.line, quote: ref(date.line)!.quote })
    const conflicts = date?.conflict
      ? [{ field: 'Next_Step_Date__c', options: date.conflict.map((c) => ({ value: c.to, ...ref(c.line)! })), note: 'Two sources name different dates. The rep picks one; the server never guesses.' }]
      : []
    return {
      deal_id: d.id,
      pain: ref(s.painLine),
      agreed_next_step: ref(s.mapLine),
      suggested_fields: suggested,
      conflicts,
      outreach_allowed: this.dnc.check(d.contact).allowed,
    }
  }

  // ---- draft and patch -----------------------------------------------------------------

  draftFollowup(user: string, input: { deal_id: string; subject?: string; body?: string; cites?: string[] }) {
    return this.guarded(user, 'draft_followup', input.deal_id, () => {
      const d = this.deal(user, input.deal_id)
      this.requireOutreachAllowed(d)
      const s = this.seed.get(d.id)!
      const fromDataset = input.body == null
      if (fromDataset && !s.draft) throw new GuardError('unknown_draft', 'No dataset draft for this deal; pass subject, body and cites.')
      const subject = (input.subject ?? s.draft?.subject ?? '').trim()
      const body = fromDataset ? s.draft!.body : input.body!
      const cites = input.cites ?? (fromDataset ? s.draft!.cites : [])
      if (!subject) throw new GuardError('invalid_value', 'The draft needs a subject.')
      if (!body.trim() || body.length > BODY_MAX) throw new GuardError('invalid_value', `The draft body must be 1–${BODY_MAX} characters.`)
      for (const id of cites) {
        if (!d.activities.lines.some((l) => l.id === id)) throw new GuardError('bad_citation', `Cited line ${id} is not in this deal's call or thread.`, { line: id })
      }
      const markers = [...new Set([...body.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])))]
      const bad = markers.filter((n) => n < 1 || n > cites.length)
      if (bad.length) throw new GuardError('bad_citation', `Citation marker(s) ${bad.map((n) => `[${n}]`).join(', ')} point at no cited line.`, { markers: bad })
      if (cites.length && markers.length === 0) throw new GuardError('bad_citation', 'The draft cites lines but has no [n] markers in the body.')
      const warnings: string[] = []
      if (/\battach/i.test(body)) warnings.push('mentions_attachment: the server never invents files; the rep adds the attachment in their mail client before sending')
      const draft: Draft = { id: `drf_${randomUUID()}`, user, dealId: d.id, to: d.contact.email, subject, body, cites: [...cites], warnings, createdAt: this.clock.now() }
      this.drafts.set(draft.id, draft)
      return {
        draft_id: draft.id,
        to: draft.to,
        subject,
        body,
        citations: cites.map((id, i) => ({ marker: `[${i + 1}]`, ...this.lineRef(d, id) })),
        warnings,
        saved: false,
        note: 'Not saved yet. It is saved to the rep’s Drafts (never sent) only after the person approves.',
      }
    })
  }

  proposeCrmPatch(user: string, input: { deal_id: string; draft_id?: string; fields: FieldInput[] }) {
    return this.guarded(user, 'propose_crm_patch', input.deal_id, () => {
      const d = this.deal(user, input.deal_id)
      this.requireOutreachAllowed(d)
      let draft: Draft | null = null
      if (input.draft_id) {
        draft = this.drafts.get(input.draft_id) ?? null
        if (!draft || draft.user !== user || draft.dealId !== d.id) throw new GuardError('unknown_draft', `Draft ${input.draft_id} is not yours or not for this deal.`)
      }
      if (!input.fields?.length && !draft) throw new GuardError('invalid_value', 'A patch needs at least one field or a draft.')
      const seen = new Set<string>()
      const fields = (input.fields ?? []).map((f) => {
        const pf = this.checkField(d, f)
        if (seen.has(pf.field)) throw new GuardError('invalid_value', `${pf.field} appears twice in the patch.`)
        seen.add(pf.field)
        return pf
      })
      const warnings = this.conflictWarnings(d, fields)
      const p: Proposal = {
        id: `pat_${randomUUID()}`,
        user,
        dealId: d.id,
        company: d.company,
        contact: { name: d.contact.name, email: d.contact.email },
        fields,
        draft,
        warnings: [...warnings, ...(draft?.warnings ?? [])],
        status: 'proposed',
        createdAt: this.clock.now(),
      }
      this.proposals.set(p.id, p)
      this.audit.append({ user, event: 'patch_proposed', dealId: d.id, patchId: p.id, outcome: 'ok', detail: { fields: fields.map((f) => f.field), draft: Boolean(draft) } })
      return { patch_id: p.id, ...this.preview(p), written: false, next: 'Nothing is written until a person approves.' }
    })
  }

  /** What the approver sees: every field with its source reference, and the email. */
  preview(p: Proposal) {
    return {
      deal_id: p.dealId,
      company: p.company,
      fields: p.fields.map((f) => ({ field: f.field, from: f.from, to: f.value, source: { line: f.sourceLine, speaker: f.speaker, ts: f.sourceTs, quote: f.quote } })),
      email_draft: p.draft ? { to: p.draft.to, subject: p.draft.subject, body: p.draft.body, delivery: 'saved to Drafts, not sent' } : null,
      warnings: p.warnings,
    }
  }

  /** The newest proposal this user prepared for a deal (any status), if it is still kept. */
  latestProposalFor(user: string, dealId: string): Proposal | null {
    this.sweepPending()
    const mine = [...this.proposals.values()].filter((p) => p.user === user && p.dealId === dealId)
    return mine.reduce<Proposal | null>((a, b) => (a && a.createdAt > b.createdAt ? a : b), null)
  }

  /** The draft this user approved most recently, if it is still kept (to answer "approve" asked twice). */
  lastApplied(user: string): Proposal | null {
    this.sweepPending()
    return [...this.proposals.values()].filter((p) => p.user === user && p.status === 'applied').reduce<Proposal | null>((a, b) => (a && a.createdAt > b.createdAt ? a : b), null)
  }

  /** Proposals still waiting for this user's decision. */
  openProposals(user: string): Proposal[] {
    this.sweepPending()
    return [...this.proposals.values()].filter((p) => p.user === user && p.status === 'proposed')
  }

  /** The day the call took place (calls carry only a time of day), for telling sources apart. */
  callDateOf(dealId: string | undefined): string | undefined {
    const s = dealId ? this.seed.get(dealId) : undefined
    return s ? addDaysIso(this.clock, -s.source.daysAgo) : undefined
  }

  companyOf(dealId: string | undefined): string {
    return (dealId && this.seed.get(dealId)?.company) || dealId || ''
  }

  getProposal(user: string, patchId: string): Proposal {
    this.sweepPending()
    const p = this.proposals.get(patchId)
    if (!p || p.user !== user) throw new GuardError('unknown_patch', `Patch ${patchId} does not exist or belongs to another user.`)
    return p
  }

  /**
   * Called only from a person's approval (elicitation accept or the approval page). Applies their
   * edits, records what they changed, and mints a token bound to the final bundle. The token is
   * returned to the caller inside the server, never to the model.
   */
  issueApprovalToken(user: string, patchId: string, edits: ApprovalEdits = {}): string {
    const p = this.getProposal(user, patchId)
    if (p.status !== 'proposed') throw new GuardError('patch_already_applied', `Patch ${patchId} is already ${p.status}.`)
    const edited = { fields: [] as string[], draft: false }
    const fields: Record<string, string> = {}
    for (const f of p.fields) {
      let v = f.value
      if (f.field === 'Next Step' && edits.next_step != null && edits.next_step.trim() !== f.value) {
        v = edits.next_step.trim()
        if (!v || v.length > NEXT_STEP_MAX) throw new GuardError('invalid_value', `Next Step must be 1–${NEXT_STEP_MAX} characters.`)
        edited.fields.push(f.field)
      }
      fields[f.field] = v
    }
    let draft: ApprovedBundle['draft'] = null
    if (p.draft) {
      const subject = edits.draft_subject?.trim() || p.draft.subject
      // Browsers send textarea text with CRLF line breaks: compare and save it normalized, so an untouched email is not counted as edited.
      const norm = (t: string) => t.replace(/\r\n?/g, '\n').trim()
      const body = edits.draft_body != null && edits.draft_body.trim() ? norm(edits.draft_body) : p.draft.body
      edited.draft = subject !== p.draft.subject || norm(body) !== norm(p.draft.body)
      draft = { to: p.draft.to, subject, body: body.replace(/ ?\[\d+\]/g, '') }
    }
    const bundle: ApprovedBundle = { patchId: p.id, dealId: p.dealId, user, fields, draft }
    p.approved = { bundle, edited }
    this.audit.append({ user, event: 'approval_granted', dealId: p.dealId, patchId: p.id, edited: edited.draft || edited.fields.length > 0, outcome: 'token_issued', detail: { edited_fields: edited.fields, draft_edited: edited.draft } })
    return this.tokens.issue(bundle)
  }

  declineApproval(user: string, patchId: string, how: 'declined' | 'cancelled') {
    const p = this.getProposal(user, patchId)
    if (how === 'declined') p.status = 'declined'
    this.audit.append({ user, event: `approval_${how}`, dealId: p.dealId, patchId, outcome: 'nothing_written' })
  }

  /** The write gate. Every CRM write and mailbox draft goes through here. */
  applyPatch(user: string, patchId: string, token: string | undefined | null, via: string) {
    const p0 = this.proposals.get(patchId)
    return this.guarded(user, 'apply_patch', p0?.dealId, () => {
      const p = this.getProposal(user, patchId)
      if (p.status !== 'proposed') throw new GuardError('patch_already_applied', `Patch ${patchId} is already ${p.status}.`)
      const d = this.deal(user, p.dealId)
      // Re-check at write time: an opt-out may have arrived since the proposal, in the suppression list or in the CRM itself.
      this.requireOutreachAllowed({ ...d, contact: { ...d.contact, optOut: this.crm.readOptOut(d.id) } })
      // Re-verify every source quote, so nothing unsourced can be written even if state was tampered with.
      for (const f of p.fields) verifyQuote(d.activities.lines, f.sourceLine, f.quote, f.field)
      const bundle = p.approved?.bundle ?? { patchId: p.id, dealId: p.dealId, user, fields: Object.fromEntries(p.fields.map((f) => [f.field, f.value])), draft: p.draft ? { to: p.draft.to, subject: p.draft.subject, body: p.draft.body } : null }
      const receipt = this.tokens.redeem(token, bundle)
      // Re-read the fields about to change; stop if someone edited them since the proposal.
      const names = p.fields.map((f) => f.field)
      const current = names.length ? this.crm.readFields(d.id, names) : {}
      const stale = p.fields.filter((f) => (current[f.field] ?? null) !== f.from)
      if (stale.length) {
        throw new GuardError('stale_fields', `Stopped: ${stale.map((f) => f.field).join(', ')} changed in the CRM since the patch was proposed. Nothing was written.`, { fields: stale.map((f) => ({ field: f.field, expected: f.from, found: current[f.field] ?? null })) })
      }
      const savedDraft = this.mailbox.saveApprovedDraft(receipt)
      const written = names.length ? this.crm.applyApprovedPatch(receipt) : {}
      p.status = 'applied'
      const edited = p.approved?.edited ?? { fields: [], draft: false }
      for (const f of p.fields) {
        this.audit.append({ user, event: 'field_written', tool: via, dealId: d.id, patchId: p.id, field: f.field, value: written[f.field], sourceLine: f.sourceLine, speaker: f.speaker, sourceTs: f.sourceTs, edited: edited.fields.includes(f.field), outcome: 'written' })
      }
      if (savedDraft && p.draft) {
        this.audit.append({ user, event: 'draft_saved', tool: via, dealId: d.id, patchId: p.id, sourceLine: p.draft.cites.join(','), speaker: p.draft.cites.map((id) => this.lineRef(d, id).speaker).join(','), edited: edited.draft, outcome: 'saved_to_drafts_not_sent', detail: { draft_id: savedDraft.id } })
      }
      return {
        status: 'applied',
        deal_id: d.id,
        fields_written: written,
        email: savedDraft ? { draft_id: savedDraft.id, to: savedDraft.to, subject: savedDraft.subject, status: 'saved to the rep’s Drafts; not sent' } : null,
        crm_api_calls: { reread: 1, write: names.length ? 1 : 0 },
      }
    })
  }

  auditFor(user: string, dealId?: string) {
    return { entries: this.audit.list({ user, dealId }), chain_valid: this.audit.verify() }
  }

  // ---- internals -----------------------------------------------------------------------

  /** Drafts and proposals hold quotes and email text: like the deal context, they are deleted after 15 minutes. */
  private sweepPending() {
    const cutoff = this.clock.now() - CACHE_TTL_MS
    for (const [id, d] of this.drafts) if (d.createdAt <= cutoff) this.drafts.delete(id)
    for (const [id, p] of this.proposals) if (p.createdAt <= cutoff) this.proposals.delete(id)
  }

  private deal(user: string, dealId: string): CrmDealRecord {
    this.sweepPending()
    const d = this.cache.get(user).deals.find((x) => x.id === dealId)
    if (!d) throw new GuardError('unknown_deal', `No deal ${dealId} in your pipeline.`, { available: [...this.seed.values()].map((x) => x.company) })
    return d
  }

  private requireOutreachAllowed(d: CrmDealRecord) {
    const v = this.dnc.check(d.contact)
    if (!v.allowed) throw new GuardError('dnc_blocked', `${d.contact.name} is on a do-not-contact list (${v.reason}). No draft and no CRM write for this deal.`, { reason: v.reason, source: v.source, contact: d.contact.name, company: d.company })
  }

  private lineRef(d: CrmDealRecord, id: string) {
    const l = d.activities.lines.find((x) => x.id === id) as Line
    return { source_line_id: l.id, speaker: l.speaker, ts: l.ts }
  }

  private checkField(d: CrmDealRecord, f: FieldInput): ProposedField {
    if (!(MAPPED_FIELDS as readonly string[]).includes(f.field)) {
      throw new GuardError('field_not_mapped', `${f.field} is not a mapped field. This server writes only: ${MAPPED_FIELDS.join(', ')}.`, { field: f.field })
    }
    const field = f.field as MappedField
    const line = verifyQuote(d.activities.lines, f.source_line_id, f.quote, field)
    if (line.speaker === d.owner) {
      throw new GuardError('missing_source', `${field}: line ${line.id} is the rep speaking. CRM fields must be backed by the buyer’s own words.`, { field, line: line.id })
    }
    const value = (f.value ?? '').trim()
    if (field === 'Next Step') {
      if (!value || value.length > NEXT_STEP_MAX) throw new GuardError('invalid_value', `Next Step must be 1–${NEXT_STEP_MAX} characters.`)
    } else {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T12:00:00Z`))) {
        throw new GuardError('invalid_value', 'Next_Step_Date__c must be an ISO date (YYYY-MM-DD).')
      }
      // The date itself must be in the quote, not just somewhere in the call.
      if (!normalize(f.quote).includes(normalize(longDateFromIso(value)))) {
        throw new GuardError('value_not_in_quote', `Next_Step_Date__c: ${longDateFromIso(value)} does not appear in the quoted text.`, { field })
      }
    }
    return { field, value, from: d.fields[field] ?? null, sourceLine: line.id, speaker: line.speaker, sourceTs: line.ts, quote: f.quote.trim() }
  }

  private conflictWarnings(d: CrmDealRecord, fields: ProposedField[]): string[] {
    const s = this.seed.get(d.id)!
    return fields.flatMap((f) => {
      const row = s.patch.find((p) => p.field === f.field && p.conflict)
      if (!row?.conflict) return []
      const others = row.conflict.filter((c) => c.line !== f.sourceLine)
      return others.length ? [`conflict: ${f.field} has another source (${others.map((o) => `line ${o.line} says ${o.to}`).join('; ')}). Confirm the right one before approving.`] : []
    })
  }

  private guarded<T>(user: string, tool: string, dealId: string | undefined, fn: () => T): T {
    try {
      return fn()
    } catch (e) {
      if (e instanceof GuardError) {
        this.audit.append({ user, event: e.code === 'dnc_blocked' ? 'dnc_blocked' : 'rejected', tool, dealId, outcome: e.code, detail: { message: e.message } })
      }
      throw e
    }
  }
}

export interface World {
  clock: Clock
  crm: FakeCrm
  mailbox: FakeMailbox
  dnc: DncRegistry
  cache: DealContextCache
  tokens: ApprovalTokens
  audit: AuditLog
  service: CleverService
}

/** Everything in memory: one world per server process (or per test). */
export function createWorld(clock: Clock = systemClock): World {
  const seed = loadDeals(clock)
  const crm = new FakeCrm(seed)
  const mailbox = new FakeMailbox(clock)
  const dnc = new DncRegistry()
  const audit = new AuditLog(clock)
  const cache = new DealContextCache(crm, clock, (user, deals) => audit.append({ user, event: 'batch_read', outcome: 'ok', detail: { deals, api_calls: 1 } }))
  const tokens = new ApprovalTokens(clock)
  const service = new CleverService(clock, crm, mailbox, dnc, cache, tokens, audit, seed)
  return { clock, crm, mailbox, dnc, cache, tokens, audit, service }
}
