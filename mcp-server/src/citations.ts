// "No quote, no write": a quote must appear verbatim in the named line of this deal's call or
// thread. Matching ignores case, whitespace runs and curly vs straight quotes, nothing else.
import { GuardError } from './errors.js'
import type { Line } from './data/deals.js'

export const MIN_QUOTE_CHARS = 12

export function normalize(s: string): string {
  return s
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”‟″]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

export function verifyQuote(lines: Line[], lineId: string | undefined, quote: string | undefined, label: string): Line {
  if (!lineId || !quote || !quote.trim()) {
    throw new GuardError('missing_source', `${label}: every field needs a source line id and a verbatim quote.`, { field: label })
  }
  const line = lines.find((l) => l.id === lineId)
  if (!line) throw new GuardError('unknown_line', `${label}: line ${lineId} is not in this deal's call or thread.`, { field: label, line: lineId })
  const q = normalize(quote)
  if (q.length < MIN_QUOTE_CHARS) {
    throw new GuardError('missing_source', `${label}: the quote must be at least ${MIN_QUOTE_CHARS} characters of the source line.`, { field: label })
  }
  if (!normalize(line.text).includes(q)) {
    throw new GuardError('quote_not_found', `${label}: the quote does not appear in line ${lineId} (${line.speaker}).`, { field: label, line: lineId })
  }
  return line
}
