// Guardrail 1: nothing is written or saved unless a person approves; the one-time permission is
// bound to the exact content, never reaches the model, and cannot be forged, reused or borrowed.
import { describe, expect, it } from 'vitest'
import { TOKEN_TTL_MS, type WriteReceipt } from '../src/approvals.js'
import { codeOf, connect, decline, prepareNorthpeak } from './helpers.js'

describe('approval gate', () => {
  it('writes only after a person approves, and never shows any permission code to the model', async () => {
    const h = await connect()
    const { res } = await prepareNorthpeak(h)
    const before = h.world.crm.peek('northpeak')!

    // Preparing wrote and saved nothing.
    expect(res.data.saved_or_written_yet).toBe(false)
    expect(h.world.crm.apiCalls.write).toBe(0)
    expect(h.world.mailbox.listDrafts(h.user)).toHaveLength(0)

    const done = await h.call('approve_and_save_draft', { company: 'Northpeak Logistics' })
    expect(done.isError).toBe(false)
    expect(done.data).toMatchObject({ ok: true, email_saved_to_drafts: true, email_sent: false })
    expect(h.prompts[0]).toContain('Send us the security review packet') // the person saw the source quote first
    expect(JSON.stringify(done.raw)).not.toMatch(/apt_/)

    const after = h.world.crm.peek('northpeak')!
    expect(after['Next Step']).toBe('Send security packet; Chicago pilot in Jan')
    expect(after.Next_Step_Date__c).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(after.Pain_Point__c).toBe(before.Pain_Point__c) // not a writable field: untouched
    expect(h.world.mailbox.listDrafts(h.user)).toHaveLength(1)
  })

  it('works without naming the company when exactly one draft is waiting, and is safe to ask twice', async () => {
    const h = await connect()
    await prepareNorthpeak(h)
    expect((await h.call('approve_and_save_draft')).isError).toBe(false)
    const again = await h.call('approve_and_save_draft')
    expect(again.text).toContain('Уже сохранено раньше')
    expect(h.world.crm.apiCalls.write).toBe(1) // not written twice
    expect(h.world.mailbox.listDrafts(h.user)).toHaveLength(1)
  })

  it('explains the [n] marks in the window and keeps them out of the saved email', async () => {
    const h = await connect()
    await prepareNorthpeak(h)
    await h.call('approve_and_save_draft', { company: 'Northpeak' })
    expect(h.prompts[0]).toContain('[1] Priya Raman (звонок ') // where each number comes from
    expect(h.prompts[0]).toContain('не попадут')
    const saved = h.world.mailbox.listDrafts(h.user)[0]
    expect(saved.body).not.toMatch(/\[\d+\]/)
    expect(saved.body).toContain('Chicago team can start in January')
  })

  it('does not count CRLF line breaks from a web form as an edit', async () => {
    const h = await connect()
    const { proposal } = await prepareNorthpeak(h)
    const body = proposal.draft!.body.replace(/\n/g, '\r\n') + '\r\n'
    h.world.service.issueApprovalToken(h.user, proposal.id, { draft_body: body, draft_subject: proposal.draft!.subject, next_step: proposal.fields[0].value })
    expect(proposal.approved!.edited).toEqual({ fields: [], draft: false })
  })

  it('writes nothing when the person declines or closes the window', async () => {
    const h = await connect()
    await prepareNorthpeak(h)
    h.setApprover(decline)
    const res = await h.call('approve_and_save_draft', { company: 'Northpeak' })
    expect(res.data).toMatchObject({ ok: true, saved_or_written: false, declined_by_person: true })
    expect(h.world.crm.apiCalls.write).toBe(0)
    expect(h.world.mailbox.listDrafts(h.user)).toHaveLength(0)
    // A declined draft cannot be approved later by the model asking again.
    expect((await h.call('approve_and_save_draft', { company: 'Northpeak' })).isError).toBe(true)
    expect(h.world.crm.apiCalls.write).toBe(0)

    const h2 = await connect()
    await prepareNorthpeak(h2)
    h2.setApprover(() => ({ action: 'cancel' }))
    expect((await h2.call('approve_and_save_draft')).data.saved_or_written).toBe(false)
    expect(h2.world.crm.apiCalls.write).toBe(0)
  })

  it('does nothing when no draft was prepared', async () => {
    const h = await connect()
    const res = await h.call('approve_and_save_draft')
    expect(res.isError).toBe(true)
    expect(h.world.crm.apiCalls.write).toBe(0)
    expect(h.prompts).toHaveLength(0)
  })

  it('the write gate rejects no permission, a made-up one, a reused, expired, foreign-user or other-draft one', async () => {
    const h = await connect()
    const s = h.world.service
    const { proposal } = await prepareNorthpeak(h)
    const id = proposal.id

    expect(codeOf(() => s.applyPatch(h.user, id, undefined, 'test'))).toBe('approval_required')
    expect(codeOf(() => s.applyPatch(h.user, id, 'apt_' + 'A'.repeat(43), 'test'))).toBe('token_invalid')

    // A real permission, but issued for a different prepared draft.
    const { proposal: other } = await prepareNorthpeak(h)
    const otherToken = s.issueApprovalToken(h.user, other.id)
    expect(codeOf(() => s.applyPatch(h.user, id, otherToken, 'test'))).toBe('token_wrong_patch')

    // Expired.
    const { proposal: p3 } = await prepareNorthpeak(h)
    const t3 = s.issueApprovalToken(h.user, p3.id)
    h.clock.advance(TOKEN_TTL_MS + 1)
    expect(codeOf(() => s.applyPatch(h.user, p3.id, t3, 'test'))).toBe('token_expired')

    // Issued to another user.
    const { proposal: p4 } = await prepareNorthpeak(h)
    const t4 = s.issueApprovalToken(h.user, p4.id)
    expect(codeOf(() => s.applyPatch('maya.chen', p4.id, t4, 'test'))).toBe('unknown_patch')
    const bundle = { patchId: p4.id, dealId: 'northpeak', user: 'maya.chen', fields: {}, draft: null }
    expect(() => h.world.tokens.redeem(t4, bundle)).toThrowError(/another user/)
    expect(h.world.crm.apiCalls.write).toBe(0)

    // The valid permission works once, then is spent.
    const good = s.issueApprovalToken(h.user, id)
    expect(s.applyPatch(h.user, id, good, 'test').status).toBe('applied')
    expect(codeOf(() => s.applyPatch(h.user, id, good, 'test'))).toBe('patch_already_applied')
    expect(h.world.crm.apiCalls.write).toBe(1)

    // Every refusal is in the audit log.
    const rejected = h.world.audit.list({ event: 'rejected' }).map((e) => e.outcome)
    expect(rejected).toEqual(expect.arrayContaining(['approval_required', 'token_invalid', 'token_wrong_patch', 'token_expired']))
  })

  it('binds the permission to the exact content: it fails if what is written differs', async () => {
    const h = await connect()
    const { proposal } = await prepareNorthpeak(h)
    const token = h.world.service.issueApprovalToken(h.user, proposal.id)
    const tampered = { patchId: proposal.id, dealId: 'northpeak', user: h.user, fields: { 'Next Step': 'Something else' }, draft: null }
    expect(() => h.world.tokens.redeem(token, tampered)).toThrowError(/different patch/)
  })

  it('the CRM and mailbox refuse writes without a receipt from a redeemed permission', async () => {
    const h = await connect()
    const fake = Object.freeze({ bundle: { patchId: 'x', dealId: 'northpeak', user: h.user, fields: { 'Next Step': 'pwned' }, draft: null }, patchHash: 'x', redeemedAt: 0 }) as WriteReceipt
    expect(() => h.world.crm.applyApprovedPatch(fake)).toThrowError(/no approval receipt/)
    expect(() => h.world.mailbox.saveApprovedDraft(fake)).toThrowError(/no approval receipt/)
    expect(h.world.crm.peek('northpeak')!['Next Step']).toBe('Follow up')
  })
})
