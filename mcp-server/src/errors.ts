// Every rejection the server makes has a stable code, so the audit log, tests and the
// MCP client all see the same reason.
export type GuardCode =
  | 'unknown_deal'
  | 'unknown_line'
  | 'unknown_draft'
  | 'unknown_patch'
  | 'dnc_blocked'
  | 'missing_source'
  | 'quote_not_found'
  | 'value_not_in_quote'
  | 'field_not_mapped'
  | 'invalid_value'
  | 'bad_citation'
  | 'approval_required'
  | 'token_invalid'
  | 'token_used'
  | 'token_expired'
  | 'token_wrong_patch'
  | 'token_wrong_user'
  | 'patch_already_applied'
  | 'stale_fields'
  | 'approval_declined'
  | 'approval_unavailable'

export class GuardError extends Error {
  constructor(
    readonly code: GuardCode,
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message)
    this.name = 'GuardError'
  }
}
