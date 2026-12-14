// What a non-technical salesperson sees: four plain actions, three ready scenarios, and answers
// with no ids, codes or engineering words, in Russian or English.
import { describe, expect, it } from 'vitest'
import { connect } from './helpers.js'

// Words and shapes that must never reach the person (ids, permission codes, field API names, jargon).
const JARGON = /(кеш|запрос\S* к CRM|deal_id|patch_id|apt_|pat_|drf_|_id\b|__c\b|\btoken\b|токен|json|api\b|schema|схем|batch|elicit|payload|undefined|null|\[object|hash|sha-?256|mcp\b)/i

async function walk(lang: 'ru' | 'en') {
  const h = await connect(undefined, { lang })
  const texts: Array<[string, string]> = []
  const say = async (label: string, name: string, args: Record<string, unknown> = {}) => {
    const r = await h.call(name, args)
    texts.push([label, r.text])
    return r
  }
  await say('review', 'review_quiet_deals')
  await say('review, none', 'review_quiet_deals', { min_idle_days: 300 })
  await say('prepare northpeak', 'prepare_followup_draft', { company: 'northpeak' })
  await say('prepare corvid (STOP)', 'prepare_followup_draft', { company: 'Corvid' })
  await say('prepare tessaract', 'prepare_followup_draft', { company: 'Tessaract' })
  await say('prepare unknown', 'prepare_followup_draft', { company: 'Acme' })
  await say('approve nothing yet', 'approve_and_save_draft', { company: 'Halvorsen' })
  await say('approve', 'approve_and_save_draft', { company: 'Northpeak Logistics' })
  await say('approve again', 'approve_and_save_draft', { company: 'Northpeak' })
  await say('log', 'view_audit_log')
  return { h, texts }
}

describe('what the person sees', () => {
  it('shows exactly four plain actions and no technical ones', async () => {
    const h = await connect()
    const tools = (await h.client.listTools()).tools
    expect(tools.map((t) => t.name).sort()).toEqual(['approve_and_save_draft', 'prepare_followup_draft', 'review_quiet_deals', 'view_audit_log'])
    for (const t of tools) {
      expect(t.title).toBeTruthy()
      expect(`${t.title} ${t.description}`).not.toMatch(JARGON)
      // Parameters are things a person says (a company, a number of days), never ids or structures.
      for (const [name, prop] of Object.entries((t.inputSchema.properties ?? {}) as Record<string, { type?: string; description?: string }>)) {
        expect(['company', 'min_idle_days', 'date_option']).toContain(name)
        expect(['string', 'integer', 'number']).toContain(prop.type)
        expect(prop.description).toBeTruthy()
      }
    }
    // The approval write cannot be reached except through the person's own approval.
    expect(tools.find((t) => t.name === 'approve_and_save_draft')!.description).toContain('Без одобрения человека не делает ничего')
  })

  it('offers the three one-click scenarios, each with ready text', async () => {
    const h = await connect()
    const { prompts } = await h.client.listPrompts()
    expect(prompts.map((p) => p.title)).toEqual([
      'Разобрать зависшие сделки за неделю и подготовить фоллоу-апы',
      'Проверить сделку Northpeak Logistics и подготовить письмо с цитатами',
      'Показать журнал всех одобренных действий',
    ])
    for (const p of prompts) {
      expect(p.arguments ?? []).toHaveLength(0) // one click, nothing to fill in
      const got = await h.client.getPrompt({ name: p.name })
      const text = (got.messages[0].content as { text: string }).text
      expect(got.messages[0].role).toBe('user')
      expect(text).not.toMatch(JARGON)
      expect(text).toMatch(/одобр/i) // every scenario keeps the person in charge
    }
  })

  it('answers every step in plain words (Russian)', async () => {
    const { texts } = await walk('ru')
    for (const [label, text] of texts) {
      expect(text.length, label).toBeGreaterThan(20)
      // Quotes and drafts are the synthetic English deal data; check only the words around them.
      const own = text.split('\n').filter((l) => !/^\s*(Источник:|источник:|Hi |Best,|Тема:)/.test(l) && !/«.*»/.test(l)).join('\n')
      expect(own, label).not.toMatch(JARGON)
    }
    const get = (label: string) => texts.find(([l]) => l === label)![1]
    expect(get('prepare unknown')).toContain('Не нашёл такую сделку')
    expect(get('prepare corvid (STOP)')).toContain('Нельзя')
    expect(get('approve nothing yet')).toContain('Сначала скажите')
    expect(get('approve')).toContain('сохранено в «Черновики»')
    expect(get('approve')).toContain('не отправлено')
    expect(get('approve again')).toContain('Уже сохранено раньше')
    expect(get('review, none')).toContain('нет')
  })

  it('has the same plain answers in English', async () => {
    const { texts } = await walk('en')
    for (const [label, text] of texts) {
      const own = text.split('\n').filter((l) => !/^\s*(Source:|source:|Hi |Best,|Subject:)/.test(l) && !/“.*”/.test(l)).join('\n')
      expect(own, label).not.toMatch(JARGON)
    }
    expect(texts.find(([l]) => l === 'approve')![1]).toContain('in your Drafts folder')
    expect(texts.find(([l]) => l === 'approve')![1]).toContain('has not been sent')
    expect(texts.map(([, t]) => t).join('\n')).not.toContain('«') // English quotation marks only
  })

  it('understands a company by its short name, and says what is available when it cannot', async () => {
    const h = await connect()
    for (const name of ['northpeak', 'Northpeak Logistics', 'NORTHPEAK', 'the Halvorsen deal', 'meridian supply']) {
      expect((await h.call('prepare_followup_draft', { company: name })).isError, name).toBe(false)
    }
    const unknown = await h.call('prepare_followup_draft', { company: 'Acme' })
    expect(unknown.isError).toBe(true)
    expect(unknown.text).toContain('Northpeak Logistics')
    expect(unknown.text).toContain('Meridian Supply Co')
  })

  it('works for a person with no profile header: the demo profile', async () => {
    const h = await connect()
    expect(h.user).toBe('demo-sales-rep')
    await h.call('prepare_followup_draft', { company: 'Northpeak' })
    await h.call('approve_and_save_draft')
    expect(h.world.mailbox.listDrafts('demo-sales-rep')).toHaveLength(1)
  })

  it('never says a draft was sent, and says the demo does not touch the real mailbox or CRM', async () => {
    const { texts } = await walk('ru')
    const all = texts.map(([, t]) => t).join('\n')
    expect(all).not.toMatch(/отправлено клиенту|письмо отправлено|уже отправил/i)
    expect(all).toContain('настоящие CRM и почта не затрагиваются')
    expect(all).toContain('ваша настоящая почта и CRM не затрагиваются')
  })

  it('warns, before approval, when the email mentions an attachment (the server never attaches files)', async () => {
    const h = await connect()
    const r = await h.call('prepare_followup_draft', { company: 'Northpeak' })
    expect(r.text).toContain('Я файлы не прикладываю')
  })
})
