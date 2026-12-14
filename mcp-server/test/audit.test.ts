// Guardrail 5: an append-only audit log with the field, source line, speaker, timestamp and an
// edited flag, shown to the person in plain words.
import { describe, expect, it } from 'vitest'
import { AuditLog } from '../src/audit.js'
import { connect, prepareNorthpeak } from './helpers.js'

describe('audit log', () => {
  it('records each written field with its source line, speaker, timestamp and edited flag', async () => {
    const h = await connect()
    await prepareNorthpeak(h)
    // The person rewrites the next step in the approval window; the date is approved as proposed.
    h.setApprover((_msg, defaults) => ({ action: 'accept', content: { ...defaults, next_step: 'Security packet out; Chicago pilot kicks off in January' } }))
    const res = await h.call('approve_and_save_draft', { company: 'Northpeak' })
    expect(res.text).toContain('Ваши правки учтены')

    const written = h.world.audit.list({ event: 'field_written', dealId: 'northpeak' })
    expect(written).toHaveLength(2)
    const next = written.find((e) => e.field === 'Next Step')!
    const date = written.find((e) => e.field === 'Next_Step_Date__c')!
    expect(next).toMatchObject({ user: h.user, sourceLine: 'n4', speaker: 'Priya Raman', sourceTs: '14:32', edited: true, value: 'Security packet out; Chicago pilot kicks off in January' })
    expect(date).toMatchObject({ sourceLine: 'n4', speaker: 'Priya Raman', sourceTs: '14:32', edited: false })
    expect(next.at).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    expect(h.world.audit.list({ event: 'draft_saved' })[0]).toMatchObject({ sourceLine: 'n4,n5', edited: false, outcome: 'saved_to_drafts_not_sent' })

    // Calls, the one CRM read and the approval are logged too; the quote text itself is not stored.
    const events = new Set(h.world.audit.list({ user: h.user }).map((e) => e.event))
    for (const ev of ['tool_call', 'batch_read', 'patch_proposed', 'approval_granted', 'field_written', 'draft_saved']) expect(events).toContain(ev)
    expect(JSON.stringify(h.world.audit.list())).not.toContain('Send us the security review packet')
  })

  it('shows the log in plain words, flags manual edits and confirms it was not changed', async () => {
    const h = await connect()
    const empty = await h.call('view_audit_log')
    expect(empty.text).toContain('пока нет')
    await prepareNorthpeak(h)
    h.setApprover((_m, d) => ({ action: 'accept', content: { ...d, next_step: 'Edited by me' } }))
    await h.call('approve_and_save_draft')
    const log = await h.call('view_audit_log')
    expect(log.isError).toBe(false)
    expect(log.text).toContain('Northpeak Logistics')
    expect(log.text).toContain('Priya Raman (звонок ')
    expect(log.text).toContain('Правили вручную: да')
    expect(log.text.split('\n').filter((l) => l.startsWith('• ') && l.includes('Northpeak'))).toHaveLength(1) // one line per approval
        expect(log.text).toContain('Задним числом записи не правились')
    expect(log.data.log_unchanged).toBe(true)
    expect((await h.call('view_audit_log', { company: 'Halvorsen' })).text).toContain('пока нет')
  })

  it('is append-only: entries are frozen, there is no edit or delete, and tampering breaks the hash chain', async () => {
    const h = await connect()
    await prepareNorthpeak(h)
    await h.call('approve_and_save_draft')
    const log = h.world.audit

    const methods = Object.getOwnPropertyNames(AuditLog.prototype).filter((m) => m !== 'constructor').sort()
    expect(methods).toEqual(['append', 'list', 'toCsv', 'verify'])

    const entries = log.list()
    expect(log.verify()).toBe(true)
    entries[0].user = 'someone.else'
    expect(log.list()[0].user).toBe(h.user) // returned entries are copies
    expect(log.verify(entries)).toBe(false)
    const fresh = log.list()
    expect(log.verify([...fresh.slice(0, 2), ...fresh.slice(3)])).toBe(false)

    const appended = log.append({ user: 'x', event: 'probe' })
    expect(Object.isFrozen(appended)).toBe(true)
    expect(() => {
      ;(appended as { event: string }).event = 'changed'
    }).toThrow()
  })

  it('exports CSV filterable per user', async () => {
    const h = await connect()
    await h.call('review_quiet_deals')
    const csv = h.world.audit.toCsv({ user: h.user })
    expect(csv.split('\n')[0]).toBe('seq,at,user,event,tool,dealId,patchId,field,sourceLine,speaker,sourceTs,edited,outcome,hash')
    expect(csv).toContain('"batch_read"')
    expect(h.world.audit.toCsv({ user: 'nobody' }).split('\n')).toHaveLength(1)
  })
})
