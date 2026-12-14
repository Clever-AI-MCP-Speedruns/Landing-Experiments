// Guardrail 2: every CRM field carries a verbatim quote from the buyer's own line. The checks live in
// the service the four actions run on, so they are tested there; the date-conflict question is
// tested through the action a person uses.
import { describe, expect, it } from 'vitest'
import { codeOf, connect } from './helpers.js'

const N4 = 'Send us the security review packet by'

describe('cite your source', () => {
  it('accepts a field whose quote is verbatim in the named buyer line', async () => {
    const h = await connect()
    const p = h.world.service.proposeCrmPatch(h.user, { deal_id: 'northpeak', fields: [{ field: 'Next Step', value: 'Send security packet', source_line_id: 'n4', quote: '  send us the SECURITY review packet ' }] })
    expect(p.fields[0].source).toMatchObject({ line: 'n4', speaker: 'Priya Raman', ts: '14:32' })
  })

  it('rejects missing, invented, misattributed and rep-sourced quotes', async () => {
    const h = await connect()
    const propose = (f: Record<string, unknown>) => () => h.world.service.proposeCrmPatch(h.user, { deal_id: 'northpeak', fields: [{ field: 'Next Step', value: 'X', source_line_id: 'n4', quote: N4, ...f } as never] })

    expect(codeOf(propose({ quote: '' }))).toBe('missing_source')
    expect(codeOf(propose({ quote: 'They promised to sign a 3-year deal' }))).toBe('quote_not_found')
    expect(codeOf(propose({ source_line_id: 'n2' }))).toBe('quote_not_found') // real quote, wrong line
    expect(codeOf(propose({ source_line_id: 'h3', quote: 'Send the revised pricing with the 3-year option' }))).toBe('unknown_line') // another deal's call
    expect(codeOf(propose({ source_line_id: 'n3', quote: 'what would you need from us to move forward' }))).toBe('missing_source') // the rep's own words
    expect(codeOf(propose({ quote: 'Send' }))).toBe('missing_source') // too short to be a citation
  })

  it('requires the date itself to be in the quote, and writes only the next step and its date', async () => {
    const h = await connect()
    const s = h.world.service
    const date = s.extractCommitments(h.user, 'northpeak').suggested_fields.find((f) => f.field === 'Next_Step_Date__c')!
    expect(codeOf(() => s.proposeCrmPatch(h.user, { deal_id: 'northpeak', fields: [{ ...date, value: '2030-01-01' }] }))).toBe('value_not_in_quote')
    const unmapped = { field: 'Pain_Point__c', value: 'Backfilling', source_line_id: 'n2', quote: 'our reps spend Friday afternoons backfilling Salesforce' }
    expect(codeOf(() => s.proposeCrmPatch(h.user, { deal_id: 'northpeak', fields: [unmapped] }))).toBe('field_not_mapped')
  })

  it('asks the person which date is right instead of guessing when two sources disagree', async () => {
    const h = await connect()
    const ask = await h.call('prepare_followup_draft', { company: 'Tessaract' })
    expect(ask.data.date_choice_needed).toBe(true)
    expect(ask.data.crm_changes.map((c: any) => c.field)).toEqual(['Следующий шаг']) // no date was guessed
    expect(ask.text).toContain('Вариант 1')
    expect(ask.text).toContain('Вариант 2')
    expect(ask.text).toContain('источники расходятся')
    expect(ask.text).toMatch(/звонок \d+ \S+, 21:40/) // the call has a day, so the two sources can be compared
    expect(ask.text).toContain(', свежее')

    const picked = await h.call('prepare_followup_draft', { company: 'Tessaract', date_option: 2 })
    expect(picked.isError).toBe(false)
    expect(picked.data.date_choice_needed).toBe(false)
    expect(picked.data.crm_changes.map((c: any) => c.field)).toEqual(['Следующий шаг', 'Дата следующего шага'])
    expect(picked.text).toContain('по другому источнику срок')
    expect(h.world.crm.apiCalls.write).toBe(0)
  })

  it('rejects draft citation markers that point at no source line', async () => {
    const h = await connect()
    const s = h.world.service
    expect(codeOf(() => s.draftFollowup(h.user, { deal_id: 'northpeak', subject: 'Hi', body: 'You asked for the packet [1] and pricing [2].', cites: ['n4'] }))).toBe('bad_citation')
    expect(codeOf(() => s.draftFollowup(h.user, { deal_id: 'northpeak', subject: 'Hi', body: 'Pricing [1].', cites: ['h3'] }))).toBe('bad_citation')
  })
})
