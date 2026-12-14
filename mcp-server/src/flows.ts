// The four things a salesperson can do, written in business words. Each one calls the strict
// service underneath (DNC, cited quotes, approval gate, audit) and returns plain text for the
// person plus structured data for the model. No ids, tokens or error codes in the text.
import { GuardError } from './errors.js'
import type { ApprovalEdits, Proposal, World } from './service.js'
import { dateLabel, dncReason, errorText, fieldLabel, type Lang, money, timeText, tr, valueText, whenOf, quote } from './text.js'

export interface FlowResult {
  text: string
  data: Record<string, unknown>
  isError?: boolean
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim()

export class Flows {
  constructor(
    readonly world: World,
    readonly user: string,
    readonly lang: Lang,
  ) {}

  private get service() {
    return this.world.service
  }
  /** Where a quote comes from, with the day for calls so two sources can be told apart. */
  private when(dealId: string, ts: string) {
    return whenOf(ts, this.lang, this.service.callDateOf(dealId))
  }
  private t = (key: Parameters<typeof tr>[1], p?: Record<string, string | number>) => tr(this.lang, key, p)

  /** Turn any failure into one plain sentence. The code stays in the data for the model and tests. */
  fail(e: unknown): FlowResult {
    if (e instanceof GuardError) return { text: errorText(e, this.lang), data: { ok: false, stopped_by: e.code }, isError: true }
    return { text: this.t('err.internal'), data: { ok: false, stopped_by: 'internal_error' }, isError: true }
  }

  /** "northpeak", "Northpeak Logistics" or "the Halvorsen deal" → the deal; asks again if unclear. */
  private resolveDeal(query: string): string {
    const all = this.service.getDealsBatch(this.user, { limit: 200 }).deals
    const names = all.map((d) => d.company)
    const q = norm(query ?? '')
    const hit = (pred: (c: { id: string; company: string }) => boolean) => all.filter((d) => pred({ id: d.deal_id, company: d.company }))
    const words = q.split(' ').filter((w) => w.length >= 3)
    const stages = [
      hit((d) => d.id === q || norm(d.company) === q),
      hit((d) => q.length >= 3 && (norm(d.company).includes(q) || q.includes(norm(d.company)))),
      hit((d) => words.some((w) => norm(d.company).split(' ').includes(w) || d.id === w)),
    ]
    for (const found of stages) {
      if (found.length === 1) return found[0].deal_id
      if (found.length > 1) throw new GuardError('unknown_deal', 'Ambiguous company name.', { ambiguous: true, available: found.map((f) => f.company) })
    }
    throw new GuardError('unknown_deal', 'No such deal.', { available: names })
  }

  // ---- 1. review_quiet_deals ----------------------------------------------------------------

  reviewQuietDeals(minIdleDays?: number): FlowResult {
    try {
      const days = Math.max(1, Math.min(minIdleDays ?? 5, 365))
      const batch = this.service.getDealsBatch(this.user, { idle_days_min: days, limit: 200 })
      const deals = [...batch.deals].sort((a, b) => b.idle_days - a.idle_days)
      if (!deals.length) return { text: this.t('review.none', { days }), data: { quiet_deals: [], min_idle_days: days } }
      const rows = deals.map((d) => {
        const guard = d.outreach_allowed ? null : this.service.dncGuard(this.user, d.deal_id)
        return { d, blocked: guard ? dncReason(guard.reason, this.lang) : null }
      })
      const ok = rows.filter((r) => !r.blocked)
      const blocked = rows.filter((r) => r.blocked)
      const lines = [this.t('review.head', { n: deals.length, days })]
      if (ok.length) {
        lines.push('', this.t('review.ok', { n: ok.length }))
        ok.forEach((r, i) => lines.push(this.t('review.okRow', { i: i + 1, company: r.d.company, amount: money(r.d.amount), stage: r.d.stage, idle: r.d.idle_days, contact: `${r.d.contact.name}, ${r.d.contact.title}` })))
      }
      if (blocked.length) {
        lines.push('', this.t('review.blocked', { n: blocked.length }))
        for (const r of blocked) lines.push(this.t('review.blockedRow', { company: r.d.company, reason: r.blocked! }))
      }
      lines.push('', this.t('review.read'), this.t('review.next'))
      return {
        text: lines.join('\n'),
        data: {
          min_idle_days: days,
          quiet_deals: rows.map((r) => ({ company: r.d.company, contact: r.d.contact.name, amount: r.d.amount, stage: r.d.stage, idle_days: r.d.idle_days, may_contact: !r.blocked, blocked_reason: r.blocked })),
        },
      }
    } catch (e) {
      return this.fail(e)
    }
  }

  // ---- 2. prepare_followup_draft ------------------------------------------------------------

  prepareFollowupDraft(company: string, dateOption?: number): FlowResult {
    try {
      const dealId = this.resolveDeal(company)
      const draft = this.service.draftFollowup(this.user, { deal_id: dealId }) // refuses a do-not-contact person
      const ex = this.service.extractCommitments(this.user, dealId)
      const fields = [...ex.suggested_fields]
      const conflict = ex.conflicts[0]
      let chosen: number | null = null
      if (conflict && dateOption != null) {
        const opt = conflict.options[dateOption - 1]
        if (!opt) throw new GuardError('invalid_value', 'Date option out of range.')
        fields.push({ field: 'Next_Step_Date__c', value: opt.value, source_line_id: opt.source_line_id, quote: opt.quote })
        chosen = dateOption
      }
      const prop = this.service.proposeCrmPatch(this.user, { deal_id: dealId, draft_id: draft.draft_id, fields })
      const p = this.service.getProposal(this.user, prop.patch_id)

      const out = [this.t('prep.head', { company: p.company, contact: `${p.contact.name}` }), '']
      out.push(this.t('prep.mail', { to: p.contact.email }), this.t('prep.subject', { subject: draft.subject }), '', draft.body)
      const legend = this.citesText(p)
      if (legend) out.push('', legend)
      out.push('')
      out.push(this.t('prep.crm'))
      for (const f of p.fields) {
        out.push(this.t('prep.row', { field: fieldLabel(f.field, this.lang), from: valueText(f.field, f.from, this.lang), to: valueText(f.field, f.value, this.lang) }))
        out.push(this.t('prep.src', { speaker: f.speaker, when: this.when(p.dealId, f.sourceTs), quote: f.quote }))
      }
      if (conflict && chosen == null) {
        out.push('', this.t('prep.conflict'))
        const day = (ts: string) => (/^\d{4}-\d{2}-\d{2}/.test(ts) ? ts.slice(0, 10) : this.service.callDateOf(dealId) ?? '')
        const newest = [...conflict.options].sort((a, b) => day(b.ts).localeCompare(day(a.ts)))[0]
        conflict.options.forEach((o, i) => out.push(this.t('prep.option', { n: i + 1, date: dateLabel(o.value, this.lang), speaker: o.speaker, when: this.when(dealId, o.ts) + (o === newest && day(o.ts) !== day(conflict.options.find((x) => x !== o)!.ts) ? this.t('prep.fresh') : ''), quote: o.quote })))
        out.push(this.t('prep.conflictAsk'))
      } else if (conflict && chosen != null) {
        const other = conflict.options[chosen === 1 ? 1 : 0]
        out.push('', this.t('prep.other', { n: chosen, date: dateLabel(other.value, this.lang) }))
      }
      if (draft.warnings.length) out.push('', this.t('prep.attach'))
      out.push('', this.t('prep.next'))
      return {
        text: out.join('\n'),
        data: {
          company: p.company,
          saved_or_written_yet: false,
          email: { to: p.contact.email, subject: draft.subject, body: draft.body },
          crm_changes: p.fields.map((f) => ({ field: fieldLabel(f.field, this.lang), from: f.from, to: f.value, source: { speaker: f.speaker, quote: f.quote } })),
          date_choice_needed: Boolean(conflict && chosen == null),
          date_options: conflict && chosen == null ? conflict.options.map((o, i) => ({ option: i + 1, date: dateLabel(o.value, this.lang), speaker: o.speaker, quote: o.quote })) : [],
        },
      }
    } catch (e) {
      return this.fail(e)
    }
  }

  // ---- 3. approve_and_save_draft ------------------------------------------------------------

  /** Which prepared draft does "approve" mean? The named company, or the only open one. */
  approvalTarget(company?: string): { proposal: Proposal } | { result: FlowResult } {
    try {
      let p: Proposal | null = null
      if (company?.trim()) {
        p = this.service.latestProposalFor(this.user, this.resolveDeal(company))
      } else {
        const open = this.service.openProposals(this.user)
        // One draft per deal: a later one replaces an earlier one for the same company.
        const byDeal = new Map(open.map((o) => [o.dealId, o]))
        if (byDeal.size > 1) {
          const list = [...byDeal.values()].map((o) => o.company).join(', ')
          return { result: { text: this.t('appr.which', { list }), data: { ok: false, prepared_for: open.map((o) => o.company) }, isError: true } }
        }
        p = [...byDeal.values()][0] ?? this.service.lastApplied(this.user)
      }
      if (!p) return { result: { text: this.t('appr.nothing'), data: { ok: false, stopped_by: 'nothing_prepared' }, isError: true } }
      if (p.status === 'declined') return { result: { text: this.t('appr.past'), data: { ok: false, stopped_by: 'declined_before' }, isError: true } }
      return { proposal: p }
    } catch (e) {
      return { result: this.fail(e) }
    }
  }

  /** "[1] who (when): quote" for every footnote in the email, so each claim can be checked. */
  private citesText(p: Proposal): string {
    if (!p.draft?.cites.length) return ''
    const lines = this.service.getContext(this.user, p.dealId).lines
    return p.draft.cites.map((id, i) => { const l = lines.find((x) => x.id === id); return l ? `[${i + 1}] ${l.speaker} (${this.when(p.dealId, l.ts)}): ${quote(l.text, this.lang)}` : '' }).filter(Boolean).join('\n')
  }

  /** What the person reads in the approval window: exactly what will be saved, with its sources. */
  approvalMessage(p: Proposal): string {
    const rows = p.fields.map((f) => this.t('appr.row', { field: fieldLabel(f.field, this.lang), from: valueText(f.field, f.from, this.lang), to: valueText(f.field, f.value, this.lang), speaker: f.speaker, when: this.when(p.dealId, f.sourceTs), quote: f.quote }))
    const legend = this.citesText(p)
    const cites = legend ? `\n\n${legend}` : ''
    const mail = p.draft ? `\n\n${this.t('appr.mail', { to: p.draft.to })}\n${this.t('prep.subject', { subject: p.draft.subject })}\n\n${p.draft.body}${cites}` : ''
    return `${this.t('appr.title', { company: p.company })}\n\n${this.t('appr.crm')}\n${rows.join('\n') || '—'}${mail}\n\n${this.t('appr.edit')}`
  }

  formLabels() {
    return { next: this.t('appr.f.next'), subject: this.t('appr.f.subject'), body: this.t('appr.f.body') }
  }

  /** The person approved (window or link): mint the one-time permission inside the server and write. */
  complete(p: Proposal, edits: ApprovalEdits, via: string): FlowResult {
    try {
      const token = this.service.issueApprovalToken(this.user, p.id, edits)
      this.service.applyPatch(this.user, p.id, token, via)
      if (via !== 'approval_page') p.reported = true // the person sees the result here; a link approval is reported on the next ask
      return this.doneResult(p)
    } catch (e) {
      return this.fail(e)
    }
  }

  /** What was saved, from the approved bundle (also used when the link was approved in a browser). */
  doneResult(p: Proposal, already = false): FlowResult {
    const lead = already ? this.t('appr.already') : this.lang === 'ru' ? 'Готово.' : 'Done.'
    const b = p.approved?.bundle
    const mail = b?.draft ? this.t('appr.doneMail', { contact: p.contact.name }) : ''
    const rows = Object.entries(b?.fields ?? {}).map(([f, v]) => `${fieldLabel(f, this.lang)}: ${quote(valueText(f, v, this.lang), this.lang)}`)
    const crm = rows.length ? this.t('appr.doneCrm', { rows: rows.join('; ') }) : ''
    const edited = p.approved && (p.approved.edited.draft || p.approved.edited.fields.length) ? this.t('appr.edited') : ''
    return {
      text: this.t('appr.done', { lead, mail, crm, edited, demo: this.t('demo.note') }),
      data: { ok: true, company: p.company, email_saved_to_drafts: Boolean(b?.draft), email_sent: false, crm_updated: Object.fromEntries(Object.entries(b?.fields ?? {}).map(([f, v]) => [fieldLabel(f, this.lang), v])), edited_by_person: Boolean(edited) },
    }
  }

  declined(p: Proposal): FlowResult {
    this.service.declineApproval(this.user, p.id, 'declined')
    return { text: this.t('appr.declined'), data: { ok: true, saved_or_written: false, declined_by_person: true } }
  }

  cancelled(p: Proposal): FlowResult {
    this.service.declineApproval(this.user, p.id, 'cancelled')
    return { text: this.t('appr.cancelled'), data: { ok: true, saved_or_written: false } }
  }

  linkResult(url: string): FlowResult {
    return { text: this.t('appr.link', { url }), data: { ok: true, waiting_for_person: true, saved_or_written: false } }
  }

  // ---- 4. view_audit_log --------------------------------------------------------------------

  viewAuditLog(company?: string): FlowResult {
    try {
      const dealId = company?.trim() ? this.resolveDeal(company) : undefined
      const { entries, chain_valid } = this.service.auditFor(this.user, dealId)
      const decisions = entries.filter((e) => ['field_written', 'draft_saved', 'approval_declined'].includes(e.event))
      // One line per approval: the next step, the date and the email belong together.
      const groups = new Map<string, typeof decisions>()
      for (const e of decisions) groups.set(e.event === 'approval_declined' ? `d${e.seq}` : (e.patchId ?? `s${e.seq}`), [...(groups.get(e.event === 'approval_declined' ? `d${e.seq}` : (e.patchId ?? `s${e.seq}`)) ?? []), e])
      const blocked = new Map<string, string>()
      for (const e of entries.filter((x) => x.event === 'dnc_blocked')) blocked.set(this.service.companyOf(e.dealId), timeText(e.at, this.lang))
      const lines: string[] = []
      const shown = [...groups.values()]
      if (!shown.length && !blocked.size) lines.push(this.t('audit.none'))
      else {
        lines.push(this.t('audit.head', { n: shown.length + blocked.size }))
        for (const g of shown) {
          const first = g[0]
          const time = timeText(first.at, this.lang)
          const comp = this.service.companyOf(first.dealId)
          if (first.event === 'approval_declined') {
            lines.push(this.t('audit.declined', { time, company: comp }))
            continue
          }
          const fields = g.filter((e) => e.event === 'field_written')
          const what = [...fields.map((e) => this.t('audit.whatField', { field: fieldLabel(e.field ?? '', this.lang), value: valueText(e.field ?? '', e.value, this.lang) })), ...(g.some((e) => e.event === 'draft_saved') ? [this.t('audit.whatMail')] : [])].join(' ')
          const src = fields[0] ?? g[0]
          lines.push(this.t('audit.approved', { time, company: comp, who: this.user === 'demo-sales-rep' ? '' : ` (${this.user})`, what, speaker: src.speaker ?? '', when: this.when(first.dealId ?? '', src.sourceTs ?? ''), edited: this.t(g.some((e) => e.edited) ? 'audit.yes' : 'audit.no') }))
        }
        for (const [comp, time] of blocked) lines.push(this.t('audit.blocked', { time, company: comp, reason: this.t('audit.blockedReason') }))
      }
      lines.push('', this.t(chain_valid ? 'audit.valid' : 'audit.invalid'))
      return {
        text: lines.join('\n'),
        data: {
          log_unchanged: chain_valid,
          entries: decisions.map((e) => ({ at: e.at, company: this.service.companyOf(e.dealId), what: e.event, field: e.field ? fieldLabel(e.field, this.lang) : null, value: e.value ?? null, source_speaker: e.speaker ?? null, edited_by_person: Boolean(e.edited) })),
        },
        isError: !chain_valid,
      }
    } catch (e) {
      return this.fail(e)
    }
  }
}
