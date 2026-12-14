# Landing-page claims vs. this server

This table covers the claims on the landing page (`cockpit-site/src/i18n/en.js`, mirrored in `ru.js`)
about what the **server** does, and maps each to the code that enforces it. Pricing and pilot-process
copy is left out. The landing copy was edited to match this table (see "Synced copy" at the end).

Status key:

- **Enforced**: the code enforces it and a test covers it.
- **Partial**: some of it is enforced; the gap is named.
- **Stated as roadmap**: the landing copy now says it is planned or not built; the server has no code for it.
- **Not built, still implied**: the server has no code for it and the copy does not say so. Must be empty before a pilot.

Everything runs on synthetic data against in-memory fakes of the CRM and mailbox. "Enforced" means the
policy is real code in front of the fake. Real Salesforce, Gmail or Gong adapters don't exist yet.
The landing **sandbox** is a separate browser simulation of the same flow on the same data; it is not
this server.

## What the rep sees (four actions)

`review_quiet_deals`, `prepare_followup_draft`, `approve_and_save_draft`, `view_audit_log`, plus three
one-click scenarios. Test: `test/surface.test.ts`. The internal steps (batched read, context, DNC
check, commitments, draft, proposal, write gate) are service methods, not tools. The sandbox's
"Internal steps" panel shows those steps and says so.

## Approval and writes

| Claim (section) | Status | Enforced by | Test |
|---|---|---|---|
| "Nothing saved or written without the rep's approval; the connector never sends email" (hero.proof, never.items) | Enforced | Every write goes through `CleverService.applyPatch`, which redeems a one-time permission (`ApprovalTokens.redeem`). The CRM and mailbox refuse changes without the receipt `redeem` returns. The mailbox has no send method. | approval-token.test.ts |
| "A write call without an approval token and a source quote is rejected by the server, whatever the model was told" (trust.sub) | Enforced | Permission: `redeem`. Quote: checked when the draft is prepared (`checkField`) and again at write time (`applyPatch`). The model cannot reach the write gate: the only tool that writes is `approve_and_save_draft`, which asks a person first. Direct calls to the gate with no, made-up, reused, expired, foreign or other-draft permission are rejected and logged. | approval-token.test.ts |
| "The server issues a one-time permission bound to that content; the model never sees or produces it" (faq "How does the approval click work?") | Enforced, with a caveat | Minted in `issueApprovalToken` only from a person's approval (window or link) and redeemed in the same server call; never put in a tool result. Bound to the SHA-256 of the final fields and email, the draft and the user; expires after 10 minutes. **Caveat:** the fallback approval page is authorized by an unguessable single-use link; the model sees the link and the page has no sign-in. | approval-token.test.ts, http.test.ts |
| "If a Claude app can't show the approval window, the server gives the rep a one-time approval link instead" (faq) | Enforced | `approve_and_save_draft` checks the client's elicitation capability, falls back to `ApprovalPages` when it is missing or the window fails. | http.test.ts |
| "Claude shows the server's approval window for that exact draft and CRM update" (faq) | Partial | Uses MCP form elicitation. Whether each Claude app renders it for custom connectors is unverified except in MCP Inspector and the in-memory test client; the link is the fallback. | approval-token.test.ts, http.test.ts |
| "Every email draft and every CRM update is shown in Claude before anything is saved or written" (trust.items) | Enforced | The approval window and the page list every field (old, new), its quote, speaker and time, plus the full email. | approval-token.test.ts |
| "In this version the approver is the rep who owns the connection; manager approval and bulk queues are on the roadmap" (trust, faq) | Stated as roadmap | The person who prepared the draft approves it. No approver rules. | — |
| "Identifying approvers through your identity provider's sign-in" (faq) | Stated as roadmap | Identity is the optional `X-Rep-Id` header or the default `demo-sales-rep`. This is not authentication. | approval-token.test.ts (foreign-user permission) |
| "Approving saves the email to the rep's Drafts … the connector never sends email" (how.steps, heroCard.approvedMail, sandbox.approvedMsg) | Enforced | `FakeMailbox.saveApprovedDraft`; no send code. | approval-token.test.ts, surface.test.ts |
| "Draft-only is enforced in our server code, not by the permission itself (gmail.compose / Mail.ReadWrite)" (faq "Does the connector send the email?") | Enforced (in code); adapters stated as not built | The server has no send function. Live Gmail/Outlook adapters do not exist; the copy says the prototype uses a simulated mailbox. | approval-token.test.ts |
| "Before writing, the server re-reads the fields it will change and stops if someone edited them since the draft" (faq, compare) | Enforced | `stale_fields` in `applyPatch`. | cache.test.ts |
| "The two fields are sent as one update, so they succeed or fail together" (faq "What if a CRM write fails?") | Enforced | One `applyApprovedPatch` call. The fake CRM never rejects a write, so a CRM-side rejection is not simulated. | approval-token.test.ts |
| "Undo" button in the landing hero demo (heroCard.undo) | Stated as demo only | The button reopens the decision in the browser demo. The server has no rollback and the copy doesn't promise one. | — |

## Cite your source

| Claim (section) | Status | Enforced by | Test |
|---|---|---|---|
| "Each proposed field shows the verbatim quote and timestamp… No quote, no write" (trust.items, never.items) | Enforced | `verifyQuote`: the line must exist in this deal's call or thread and the quote (12+ characters, ignoring case, whitespace and curly quotes) must appear in it. | citations.test.ts |
| "the buyer's own quotes" (hero.sub) | Enforced | The rep's own lines are refused as a source. | citations.test.ts |
| A date written to the CRM is the date the buyer said | Enforced (beyond the copy) | `Next_Step_Date__c` must be named in the quote itself. | citations.test.ts |
| "Conflicting sources are flagged, never guessed" (trust.items) | Enforced | With two different dates the server proposes no date, lists both options with their quotes and asks the person to pick (`date_option`). | citations.test.ts |
| Draft citations `[n]` point at real lines | Enforced | Markers must map to cited lines of this deal. | citations.test.ts |
| "Pain and agreed next step pulled from the transcript, with timestamps" (compare) | Partial | On synthetic data the lines come from the dataset's annotations; the server runs no model. With real data Claude would extract them and the server would verify the quotes. | citations.test.ts |
| Attachments: "the draft preview in Claude says so, and so does the link-approval page, and the rep adds the file in their own mail client" (faq) | Enforced | A draft that mentions an attachment is flagged in the draft preview (prepare_followup_draft) and on the link-approval page; the approval window itself does not repeat it. The server never attaches files. | surface.test.ts |

## DNC / STOP

| Claim (section) | Status | Enforced by | Test |
|---|---|---|---|
| "DNC and STOP enforced by the server" / "checked before a draft exists" (hero.proof, compare) | Enforced | `requireOutreachAllowed` runs in the draft and the proposal whether or not the quiet-deals list ran. A blocked contact gets no draft and no CRM write. | dnc.test.ts |
| "again at the moment an approved change is written" (trust.items) | Enforced | Re-checked in `applyPatch`: a STOP that arrives later blocks an approved write. | dnc.test.ts |
| "An opt-out on any channel blocks the email draft and the CRM update" (trust.items) | Enforced | Any opt-out blocks email, SMS and phone, and the CRM write. | dnc.test.ts |
| "Checks the contact's CRM opt-out field and the DNC list the server holds" (trust, faq) | Enforced | CRM opt-out field plus the in-memory `DncRegistry`; both are checked again at write time, and the CRM field is re-read live then (not taken from the cached snapshot). | dnc.test.ts |
| "Sequencer suppression lists, uploaded DNC files and per-channel scoping are on the roadmap" (trust, faq) | Stated as roadmap | No integration, no upload, no per-channel scope. | — |

## Batched, cached reads

| Claim (section) | Status | Enforced by | Test |
|---|---|---|---|
| "One query per session, cached for 15 minutes per user (never shared between reps)" (trust.items, compare) | Enforced | `DealContextCache.get` keyed by user. All four actions read through it. | cache.test.ts |
| "Each approved patch adds one re-read and one write" (trust) | Enforced | A whole session plus one approval costs `{query: 1, reread: 1, write: 1}`. | cache.test.ts |
| "41 calls against roughly 240" (trust) | Enforced (arithmetic) | 1 + 2 per approval, 20 approvals; the 240 is the stated record-by-record estimate (4 reads per deal). | — |
| "Query Salesforce record by record on every prompt" never (never.items) | Enforced | No per-record read exists. | cache.test.ts |
| "Transcript and email sources are read once per cache window; live Gong, Zoom, Gmail and Outlook adapters are not built yet" (trust) | Stated as roadmap | In the prototype, call and email lines come in the same cached read. | cache.test.ts |
| "Cached up to 15 minutes, then deleted" (setup.sec) | Enforced | Expired entries are swept. Pending drafts, which hold quotes and email text, are swept on the same window. | cache.test.ts |

## Audit log

| Claim (section) | Status | Enforced by | Test |
|---|---|---|---|
| "Audit log of who approved what, when, and from which source" (compare, how) | Enforced | `field_written`, `draft_saved`, `approval_granted`, `approval_declined` entries carry user, time, field, value, source line, speaker, source time and an `edited` flag. The rep reads them in plain words through `view_audit_log`. | audit.test.ts |
| "Every action, approval, edit and blocked contact is logged… not the full quote text" (setup.sec) | Enforced | Calls, batch reads, proposals, approvals, DNC blocks and rejections are logged; quote text is not stored. | audit.test.ts |
| Append-only, hash-checked | Enforced | Frozen entries, no update or delete method, SHA-256 chain verified by `verify()` and reported as "log not changed". | audit.test.ts |
| "Exports as CSV, filterable per user" (setup.sec) | Enforced (HTTP mode) | `AuditLog.toCsv` and `GET /audit.csv?user=` (unauthenticated). | audit.test.ts, http.test.ts |
| "In this version the audit log is held in memory; durable storage and retention settings are not built yet" (setup.sec) | Stated as roadmap | In-memory; lost on restart. | — |
| "You keep the audit log" (pilot) | Stated as roadmap | Pilot-process promise; today the log survives only as a CSV export taken during the session. | — |

## Scope, isolation and platform

| Claim (section) | Status | Enforced by | Test |
|---|---|---|---|
| "Limited to the two fields the server writes (Next Step and its date), only for approved updates" (setup.sec, faq) | Enforced | `MAPPED_FIELDS = ['Next Step', 'Next_Step_Date__c']`. Any other field is refused. | citations.test.ts |
| "CRM access starts read-only" (setup.sec, hero.proof, pilot) | Stated as roadmap | No read-only mode; writes are gated by approval and the field allowlist. Describes the live pilot plan, not this prototype. | — |
| "Each rep signs in with their own Salesforce login (design for live connections); the current server has no sign-in" (setup.sec) | Stated as roadmap | Every profile sees all five synthetic deals; only caches, drafts and permissions are per user. | — |
| "The design for live pilots is a per-workspace data store and encryption keys… The prototype is a single in-memory process" (setup.sec) | Stated as roadmap | One in-memory store per process. | — |
| "The server runs no model of its own" (setup.archSub) | Enforced | No LLM calls in the code. | — |
| "Need your production CRM for you to try it" never (never.items) | Enforced | Synthetic data only; no credentials or external calls. | data-sync.test.ts |
| "Five synthetic deals" (setup.sub, setup.steps) | Enforced | Five deals, the same as the site sandbox. | data-sync.test.ts |
| Workspace URL `https://mcp.cleverai.land/w/your-team` (setup.steps) | Stated as roadmap | Labelled "Example URL" on the page. The prototype runs locally (Claude Desktop config) or behind a tunnel. | — |
| Salesforce / HubSpot, Gmail / Outlook, Gong / Zoom / Teams, Outreach / Salesloft integrations (setup.archSystems) | Stated as roadmap | In-memory fakes only; the copy says "pre-launch… runs on synthetic data… live integrations are built per pilot". | — |
| "We delete your workspace data within 30 days" (faq) | Stated as roadmap | A business commitment for pilots, not code; nothing persists past a restart today. | — |

## Synced copy

The landing page now says: emails are **saved to Drafts and never sent** by the connector; the CRM
fields are **Next Step and its date**; the mail permission discussion names the draft scopes and the
fact that they technically allow sending; approver rules, sign-in, retention, per-workspace storage,
HubSpot and the sequencer / suppression-list integrations are marked as roadmap; the sandbox's
"Tool calls" became "Internal steps"; the sandbox demo data no longer writes a pain-point field.

The pilot-process or business commitments (read-only start, audit-log ownership, workspace URL, data
deletion) are marked "Stated as roadmap": the landing says they apply to live pilots and, where it
matters, says the prototype does not do them. No row is left in "Not built, still implied".
