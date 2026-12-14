// One-time approval tokens.
//
// A token is minted only after a person approves a specific patch (MCP elicitation or the
// approval page), is bound to the SHA-256 of that exact patch + draft, the approving user and
// the patch id, expires after 10 minutes and can be redeemed once. Only the token's hash is
// stored. Redeeming returns a WriteReceipt: the CRM and mailbox fakes refuse to change anything
// without one (see systems.ts), so there is no write path that skips this module.
import { createHash, randomBytes } from 'node:crypto'
import type { Clock } from './clock.js'
import { GuardError } from './errors.js'

export const TOKEN_TTL_MS = 10 * 60_000

export interface ApprovedBundle {
  patchId: string
  dealId: string
  user: string
  /** CRM fields to write, exactly as approved. */
  fields: Record<string, string>
  /** Email to save as a draft, exactly as approved. */
  draft: { to: string; subject: string; body: string } | null
}

interface TokenRecord {
  patchId: string
  patchHash: string
  user: string
  expiresAt: number
  usedAt: number | null
}

/** Proof that a valid token was redeemed for this exact bundle. Created only by ApprovalTokens.redeem. */
export interface WriteReceipt {
  readonly bundle: Readonly<ApprovedBundle>
  readonly patchHash: string
  readonly redeemedAt: number
}

const issuedReceipts = new WeakSet<WriteReceipt>()
const consumed = new WeakMap<WriteReceipt, Set<string>>()

/** Systems call this before any change; `system` names the CRM or mailbox so each can consume a receipt once. */
export function consumeReceipt(receipt: WriteReceipt, system: string): Readonly<ApprovedBundle> {
  if (!issuedReceipts.has(receipt)) throw new GuardError('approval_required', 'Write refused: no approval receipt from the server.')
  const used = consumed.get(receipt)!
  if (used.has(system)) throw new GuardError('token_used', `Write refused: this approval was already used for ${system}.`)
  used.add(system)
  return receipt.bundle
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

// Stable JSON: keys sorted, so the same patch always hashes the same.
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`
  if (v && typeof v === 'object') {
    return `{${Object.keys(v as object)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(v ?? null)
}

export function hashBundle(b: ApprovedBundle): string {
  return sha256(canonical(b))
}

export class ApprovalTokens {
  private records = new Map<string, TokenRecord>()

  constructor(private clock: Clock) {}

  /** Mint a token for a bundle a person just approved. The caller must not hand it to the model. */
  issue(bundle: ApprovedBundle): string {
    const token = `apt_${randomBytes(32).toString('base64url')}`
    this.records.set(sha256(token), {
      patchId: bundle.patchId,
      patchHash: hashBundle(bundle),
      user: bundle.user,
      expiresAt: this.clock.now() + TOKEN_TTL_MS,
      usedAt: null,
    })
    return token
  }

  /** Check a token against the bundle about to be written, burn it, and return a write receipt. */
  redeem(token: string | undefined | null, bundle: ApprovedBundle): WriteReceipt {
    if (!token) throw new GuardError('approval_required', 'Write refused: no approval token. Only a person’s approval click issues one.')
    const rec = this.records.get(sha256(token))
    if (!rec) throw new GuardError('token_invalid', 'Write refused: the approval token is not one this server issued.')
    if (rec.usedAt != null) throw new GuardError('token_used', 'Write refused: the approval token was already used.')
    if (this.clock.now() > rec.expiresAt) throw new GuardError('token_expired', 'Write refused: the approval token expired.')
    if (rec.user !== bundle.user) throw new GuardError('token_wrong_user', 'Write refused: the approval token was issued to another user.')
    const patchHash = hashBundle(bundle)
    if (rec.patchId !== bundle.patchId || rec.patchHash !== patchHash) {
      throw new GuardError('token_wrong_patch', 'Write refused: the approval token was issued for a different patch.')
    }
    rec.usedAt = this.clock.now()
    const receipt: WriteReceipt = Object.freeze({ bundle: Object.freeze(structuredClone(bundle)), patchHash, redeemedAt: rec.usedAt })
    issuedReceipts.add(receipt)
    consumed.set(receipt, new Set())
    return receipt
  }
}
