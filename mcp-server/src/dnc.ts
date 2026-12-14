// DNC / STOP guard. Sources: the CRM opt-out field (read with the batch) and a suppression list
// standing in for the sequencer's list and uploaded CSVs. An opt-out on any channel blocks all
// outreach and all CRM writes for that contact's deal. Checked again at write time, so a STOP
// that arrives after a patch was proposed still blocks it.
export interface DncVerdict {
  allowed: boolean
  reason: string | null
  source: 'crm_opt_out' | 'suppression_list' | null
}

export class DncRegistry {
  private suppressed = new Map<string, string>()

  /** e.g. a STOP reply, a sequencer suppression or a row from an uploaded DNC CSV. */
  add(email: string, reason: string) {
    this.suppressed.set(email.trim().toLowerCase(), reason)
  }

  check(contact: { email: string; optOut: string | null }): DncVerdict {
    if (contact.optOut) return { allowed: false, reason: contact.optOut, source: 'crm_opt_out' }
    const s = this.suppressed.get(contact.email.trim().toLowerCase())
    if (s) return { allowed: false, reason: s, source: 'suppression_list' }
    return { allowed: true, reason: null, source: null }
  }
}
