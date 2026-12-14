// Deal context cache: one batched CRM read per user, kept 15 minutes, then deleted.
// Keyed by user id only, so one rep's snapshot is never served to another.
import type { Clock } from './clock.js'
import type { CrmDealRecord, FakeCrm } from './systems.js'

export const CACHE_TTL_MS = 15 * 60_000

interface Entry {
  readAt: number
  deals: CrmDealRecord[]
}

export interface ContextRead {
  deals: CrmDealRecord[]
  cache: 'hit' | 'miss'
  readAt: number
  expiresAt: number
}

export class DealContextCache {
  private entries = new Map<string, Entry>()

  constructor(
    private crm: FakeCrm,
    private clock: Clock,
    /** Called on every real CRM read, so implicit reads from any tool are audited. */
    private onRead: (user: string, deals: number) => void = () => {},
  ) {}

  get(user: string): ContextRead {
    this.sweep()
    let e = this.entries.get(user)
    let cache: 'hit' | 'miss' = 'hit'
    if (!e) {
      e = { readAt: this.clock.now(), deals: this.crm.queryDealsWithRelated() }
      this.entries.set(user, e)
      cache = 'miss'
      this.onRead(user, e.deals.length)
    }
    // Hand out copies so a caller can't mutate the cached snapshot.
    return { deals: structuredClone(e.deals), cache, readAt: e.readAt, expiresAt: e.readAt + CACHE_TTL_MS }
  }

  /** Drop expired entries: deal context, including transcript excerpts, is not kept past 15 minutes. */
  sweep() {
    const now = this.clock.now()
    for (const [user, e] of this.entries) if (now >= e.readAt + CACHE_TTL_MS) this.entries.delete(user)
  }

  size() {
    this.sweep()
    return this.entries.size
  }
}
