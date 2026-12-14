// Guardrail 3: DNC / STOP contacts get no draft and no write, and the person is told so plainly.
import { describe, expect, it } from 'vitest'
import { codeOf, connect, prepareNorthpeak } from './helpers.js'

describe('DNC and STOP', () => {
  it('blocks the draft and any write for an opted-out contact, and explains why', async () => {
    const h = await connect()
    const res = await h.call('prepare_followup_draft', { company: 'Corvid Analytics' })
    expect(res.isError).toBe(true)
    expect(res.text).toContain('Нельзя')
    expect(res.text).toContain('Marcus Oduya')
    expect(res.data.stopped_by).toBe('dnc_blocked')

    // The same refusal sits in the service, so no other path can reach this contact.
    const s = h.world.service
    const field = { field: 'Next Step', value: 'Revisit in Q1 via procurement', source_line_id: 'c2', quote: 'Talk to procurement in Q1' }
    expect(codeOf(() => s.draftFollowup(h.user, { deal_id: 'corvid', subject: 'Q1', body: 'Talk in Q1 [1]?', cites: ['c2'] }))).toBe('dnc_blocked')
    expect(codeOf(() => s.proposeCrmPatch(h.user, { deal_id: 'corvid', fields: [field] }))).toBe('dnc_blocked')

    expect((await h.call('approve_and_save_draft', { company: 'Corvid' })).isError).toBe(true)
    expect(h.world.mailbox.listDrafts(h.user)).toHaveLength(0)
    expect(h.world.crm.apiCalls.write).toBe(0)
    expect(h.world.audit.list({ event: 'dnc_blocked', dealId: 'corvid' }).length).toBeGreaterThanOrEqual(2)
  })

  it('re-checks at write time: a STOP that arrives after the draft was prepared blocks the approved write', async () => {
    const h = await connect()
    const { proposal } = await prepareNorthpeak(h)
    h.world.dnc.add('priya.raman@northpeak-logistics.com', 'replied STOP to the last email')
    const res = await h.call('approve_and_save_draft', { company: 'Northpeak' })
    expect(res.isError).toBe(true)
    expect(res.text).toContain('Нельзя')
    // Even a valid approval minted for it cannot write.
    const token = h.world.service.issueApprovalToken(h.user, proposal.id)
    expect(codeOf(() => h.world.service.applyPatch(h.user, proposal.id, token, 'test'))).toBe('dnc_blocked')
    expect(h.world.crm.peek('northpeak')!['Next Step']).toBe('Follow up')
    expect(h.world.mailbox.listDrafts(h.user)).toHaveLength(0)
  })

  it('re-reads the CRM opt-out field at write time, not the cached snapshot', async () => {
    const h = await connect()
    await prepareNorthpeak(h)
    h.world.crm.setOptOut('northpeak', 'replied STOP by SMS') // entered in the CRM after the package was read
    const res = await h.call('approve_and_save_draft', { company: 'Northpeak' })
    expect(res.isError).toBe(true)
    expect(res.text).toContain('Нельзя')
    expect(h.world.crm.apiCalls.write).toBe(0)
    expect(h.world.mailbox.listDrafts(h.user)).toHaveLength(0)
  })

  it('marks who must not be contacted in the quiet-deals list, separately from the rest', async () => {
    const h = await connect()
    const res = await h.call('review_quiet_deals')
    const corvid = res.data.quiet_deals.find((d: any) => d.company === 'Corvid Analytics')
    expect(corvid).toMatchObject({ may_contact: false })
    expect(res.data.quiet_deals.find((d: any) => d.company === 'Northpeak Logistics').may_contact).toBe(true)
    expect(res.text).toMatch(/Писать нельзя \(1\):\n• Corvid Analytics/)
  })
})
