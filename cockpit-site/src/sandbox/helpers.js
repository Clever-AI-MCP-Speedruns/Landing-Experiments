import { addDays } from '../data/deals.js'

// Long date for quotes and drafts ("December 15" / "15 декабря").
export function longDate(lang, n) {
  return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-US', { month: 'long', day: 'numeric' }).format(addDays(n))
}

// Replace {due}/{due2} in a synthetic text with real dates relative to today.
export function fill(text, deal, lang) {
  if (!text) return ''
  return text
    .replace(/\{due2\}/g, deal.due2 != null ? longDate(lang, deal.due2) : '')
    .replace(/\{due\}/g, deal.due != null ? longDate(lang, deal.due) : '')
}

export const lineById = (deal, id) => deal.lines.find((l) => l.id === id)

// Fields that will be written on approval: plain rows plus conflict rows where a source was chosen.
export function writableFields(deal, choices = {}) {
  return deal.patch.filter((p) => !p.conflict || choices[p.id] != null).map((p) => p.field)
}

export function dealStatus(deal, status) {
  return status[deal.id] || (deal.dnc ? 'blocked' : 'pending')
}
