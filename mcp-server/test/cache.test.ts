// Guardrail 4: deal context comes from one batched, cached read per user (15 minutes, never
// shared between users); each approved draft adds one re-read and one write.
import { describe, expect, it } from 'vitest'
import { CACHE_TTL_MS } from '../src/cache.js'
import { connect, prepareNorthpeak } from './helpers.js'

describe('batched, cached, per-user reads', () => {
  it('serves a whole session from one CRM query, then re-reads only what it writes', async () => {
    const h = await connect()
    const first = await h.call('review_quiet_deals')
    expect(first.data.quiet_deals).toHaveLength(5)
    expect(h.world.crm.apiCalls).toEqual({ query: 1, reread: 0, write: 0 })

    for (const company of ['Northpeak', 'Halvorsen', 'Corvid', 'Tessaract', 'Meridian']) await h.call('prepare_followup_draft', { company })
    await h.call('review_quiet_deals', { min_idle_days: 10 })
    await h.call('view_audit_log')
    expect(h.world.crm.apiCalls).toEqual({ query: 1, reread: 0, write: 0 })

    await h.call('approve_and_save_draft', { company: 'Northpeak' })
    expect(h.world.crm.apiCalls).toEqual({ query: 1, reread: 1, write: 1 })
  })

  it('never shares a snapshot between users', async () => {
    const a = await connect('rep.a')
    const b = await connect('rep.b', { world: a.world })
    await a.call('review_quiet_deals')
    a.world.crm.simulateExternalEdit('halvorsen', 'Next Step', 'Changed by a manager')
    await b.call('review_quiet_deals')
    expect(a.world.crm.apiCalls.query).toBe(2) // rep.b got its own read, not rep.a's cached one
    const seenByB = b.world.service.getDealsBatch('rep.b').deals.find((d) => d.deal_id === 'halvorsen')!
    const seenByA = a.world.service.getDealsBatch('rep.a').deals.find((d) => d.deal_id === 'halvorsen')!
    expect(seenByB.next_step).toBe('Changed by a manager')
    expect(seenByA.next_step).toBe('Send proposal')
    expect(a.world.crm.apiCalls.query).toBe(2)
  })

  it('expires after 15 minutes and deletes the cached context', async () => {
    const h = await connect()
    await h.call('review_quiet_deals')
    h.clock.advance(CACHE_TTL_MS - 1000)
    expect((await h.call('prepare_followup_draft', { company: 'Northpeak' })).isError).toBe(false)
    expect(h.world.crm.apiCalls.query).toBe(1)
    h.clock.advance(2000)
    expect(h.world.cache.size()).toBe(0) // swept, not just ignored
    await h.call('review_quiet_deals')
    expect(h.world.crm.apiCalls.query).toBe(2)
  })

  it('deletes prepared drafts (which hold quotes) after the same 15 minutes', async () => {
    const h = await connect()
    await prepareNorthpeak(h)
    h.clock.advance(CACHE_TTL_MS)
    const res = await h.call('approve_and_save_draft', { company: 'Northpeak' })
    expect(res.isError).toBe(true)
    expect(res.text).toContain('Сначала скажите')
    expect(h.world.crm.apiCalls.write).toBe(0)
  })

  it('stops the write if a field changed in the CRM since the draft was prepared', async () => {
    const h = await connect()
    await prepareNorthpeak(h)
    h.world.crm.simulateExternalEdit('northpeak', 'Next Step', 'Edited in Salesforce by the rep')
    const res = await h.call('approve_and_save_draft', { company: 'Northpeak' })
    expect(res.isError).toBe(true)
    expect(res.text).toContain('Следующий шаг')
    expect(res.text).toContain('Ничего не записано')
    expect(h.world.crm.peek('northpeak')!['Next Step']).toBe('Edited in Salesforce by the rep')
    expect(h.world.crm.apiCalls.write).toBe(0)
    expect(h.world.mailbox.listDrafts(h.user)).toHaveLength(0)
  })
})
