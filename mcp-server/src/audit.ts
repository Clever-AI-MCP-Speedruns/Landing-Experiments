// Append-only audit log. Entries are frozen, there is no update or delete method, and each
// entry carries the SHA-256 of the previous one, so any change to history breaks verify().
// It records a source reference (line id, speaker, timestamp), not the full quote text.
import { createHash } from 'node:crypto'
import type { Clock } from './clock.js'

export interface AuditInput {
  user: string
  event: string
  tool?: string
  dealId?: string
  patchId?: string
  field?: string
  value?: string
  sourceLine?: string
  speaker?: string
  sourceTs?: string
  edited?: boolean
  outcome?: string
  detail?: Record<string, unknown>
}

export interface AuditEntry extends AuditInput {
  seq: number
  at: string
  prevHash: string
  hash: string
}

const GENESIS = '0'.repeat(64)

function hashEntry(e: Omit<AuditEntry, 'hash'>): string {
  return createHash('sha256').update(JSON.stringify(e)).digest('hex')
}

export class AuditLog {
  readonly #entries: AuditEntry[] = []

  constructor(private clock: Clock) {}

  append(input: AuditInput): AuditEntry {
    const prev = this.#entries[this.#entries.length - 1]
    const base = { ...input, seq: this.#entries.length + 1, at: new Date(this.clock.now()).toISOString(), prevHash: prev ? prev.hash : GENESIS }
    const entry = Object.freeze({ ...base, hash: hashEntry(base) }) as AuditEntry
    this.#entries.push(entry)
    return entry
  }

  /** Copies, filtered. Filtering by user is how the log is reviewed per rep. */
  list(filter: { user?: string; dealId?: string; event?: string } = {}): AuditEntry[] {
    return this.#entries
      .filter((e) => (!filter.user || e.user === filter.user) && (!filter.dealId || e.dealId === filter.dealId) && (!filter.event || e.event === filter.event))
      .map((e) => ({ ...e }))
  }

  /** Recompute the hash chain. False means an entry was altered or removed. */
  verify(entries: AuditEntry[] = this.#entries): boolean {
    let prev = GENESIS
    for (const e of entries) {
      const { hash, ...rest } = e
      if (rest.prevHash !== prev || hashEntry(rest) !== hash) return false
      prev = hash
    }
    return true
  }

  toCsv(filter: { user?: string } = {}): string {
    const cols = ['seq', 'at', 'user', 'event', 'tool', 'dealId', 'patchId', 'field', 'sourceLine', 'speaker', 'sourceTs', 'edited', 'outcome', 'hash'] as const
    const esc = (v: unknown) => (v == null ? '' : `"${String(v).replace(/"/g, '""')}"`)
    return [cols.join(','), ...this.list(filter).map((e) => cols.map((c) => esc(e[c])).join(','))].join('\n')
  }
}
