# Clever AI MCP server (prototype)

A thin MCP server for one narrow job: **after a call, prepare the follow-up email and update the
Next Step field and its date. Nothing is saved or written until the rep approves, and the email is
saved as a draft, never sent.**

It is built for a sales rep who has never opened a terminal. In Claude the rep sees **four plain
actions** and **three ready-made scenarios**, and answers in everyday words (plain business English by default,
Russian with `CLEVER_LANG=ru`). Everything technical stays inside the server.

It runs on the same synthetic deals as the site's sandbox (`cockpit-site/src/data/deals.js`, copied to
`src/data/deals.source.js`; a test fails if the copy drifts). There is no real CRM, mailbox or
credential anywhere: the CRM and mailbox are in-memory fakes. All state is in memory and resets on
restart.

## What the rep sees

| Action in Claude | Plain meaning |
|---|---|
| `review_quiet_deals` | Find deals with no movement and mark right away who must not be contacted (DNC/STOP). Changes nothing. |
| `prepare_followup_draft` | For one company: the email and the new next step with its date, each backed by a customer quote. Saves nothing yet. |
| `approve_and_save_draft` | Opens an approval window. After approval the email goes to Drafts (not sent) and the next step and date are written to the CRM. |
| `view_audit_log` | What was approved and written, from which source, when, and whether the log was changed. |

Three one-click scenarios (they appear in the Claude prompt picker, under the connector):

1. Review this week's quiet deals and prepare follow-ups
2. Check the Northpeak Logistics deal and prepare an email with quotes
3. Show the log of all approved actions

Parameters are things a person says (a company name, a number of days). There are no ids, tokens or
field names in anything the rep reads. `npm run tour` prints exactly what the rep sees at every step.

## Use it in Claude Desktop (no terminal after setup)

```powershell
cd mcp-server
npm install
npm run install-desktop
```

`install-desktop` builds the server, backs up an existing Claude Desktop config and adds the connector
without touching your other servers (`--dry-run` shows the change only). Then quit Claude Desktop
completely and open it again. To do it by hand instead, run `npm run build` and add this to Claude Desktop's `claude_desktop_config.json` (Settings → Developer → Edit config),
using your own absolute paths, and restart Claude Desktop completely (quit from the tray):

```json
{
  "mcpServers": {
    "clever-ai-sales": {
      "command": "C:\\Program Files\\nodejs\\node.exe",
      "args": ["<absolute path>\\mcp-server\\dist\\stdio.js"],
      "env": { "CLEVER_LANG": "en" }
    }
  }
}
```

Claude starts the server itself. The profile is the demo profile `demo-sales-rep`; no header or URL
is needed. If Claude Desktop cannot show the approval window, the server returns a one-time approval
link (a small local page) instead.

## What the server enforces, in code rather than in a prompt

| Guardrail | Where | Test |
|---|---|---|
| Writes need a one-time permission issued for that exact draft. The model never sees it. | `src/approvals.ts`, `src/service.ts` `applyPatch` | `test/approval-token.test.ts` |
| Every CRM field carries a buyer quote that appears verbatim in the call or thread | `src/citations.ts`, `src/service.ts` `checkField` | `test/citations.test.ts` |
| DNC / STOP contacts get no draft and no write (re-checked at write time) | `src/dnc.ts`, `src/service.ts` `requireOutreachAllowed` | `test/dnc.test.ts` |
| Deal context comes from one batched read, cached 15 minutes per user and never shared | `src/cache.ts`, `src/systems.ts` | `test/cache.test.ts` |
| An append-only, hash-chained audit log | `src/audit.ts` | `test/audit.test.ts` |
| Only four plain actions are exposed; answers contain no ids, codes or jargon | `src/mcp.ts`, `src/flows.ts`, `src/text.ts` | `test/surface.test.ts` |

`CLAIMS.md` maps every server-side claim on the landing page to the code that enforces it, or says it
isn't implemented.

## Layout

```
src/
  mcp.ts            the 4 actions and 3 scenarios (thin adapter)
  flows.ts          the 4 actions in business words, on top of the service
  text.ts           every sentence the rep reads (ru / en)
  service.ts        reads, draft, propose, approve, write gate (internal, not exposed as tools)
  approvals.ts      one-time permissions and write receipts
  citations.ts      verbatim-quote check
  dnc.ts            DNC / STOP registry
  cache.ts          per-user 15-minute deal context cache
  audit.ts          append-only hash-chained audit log
  systems.ts        in-memory CRM and mailbox fakes (with API call counters)
  approvalPage.ts   approval page for apps that cannot show the approval window
  stdio.ts          entry point for Claude Desktop
  index.ts, http.ts entry point and transport for a remote custom connector (HTTP)
  tour.ts           prints the rep's whole path (npm run tour)
  data/             synthetic deals (copied from cockpit-site)
test/               one file per guardrail, plus the rep-facing surface, HTTP end to end and data-sync
```

## Commands

```powershell
npm test          # 37 tests
npm run tour      # print what the rep sees (add -- --lang en for English)
npm run typecheck
npm run build     # builds dist/stdio.js for Claude Desktop
npm run install-desktop  # build + add to Claude Desktop config (with backup)
npm run e2e:desktop      # start the server exactly as Claude Desktop does and run the Northpeak scenario over stdio
npm run dev       # HTTP server on http://127.0.0.1:3333/mcp, for MCP Inspector or a tunnel
```

## Other ways to connect

**MCP Inspector** (for engineers): `npm run dev`, then `npx @modelcontextprotocol/inspector`, transport
*Streamable HTTP*, URL `http://127.0.0.1:3333/mcp`. Open **Tools** and **Prompts**. Try
`review_quiet_deals`, then `prepare_followup_draft` with `{"company":"Northpeak"}`, then
`approve_and_save_draft` (the Inspector shows the approval form).

**Claude as a remote custom connector**: needs a public HTTPS URL (for a demo, a tunnel such as
`cloudflared tunnel --url http://localhost:3333`):

```powershell
$env:PUBLIC_URL = "https://<your-tunnel-host>"; $env:ALLOWED_HOSTS = "localhost,127.0.0.1,<your-tunnel-host>"; npm run dev
```

In Claude: **Settings → Connectors → Add custom connector**, `https://<your-tunnel-host>/mcp`. This
server has no OAuth, so anyone with the URL can use it. Keep it on synthetic data.

| Variable | Default | Purpose |
|---|---|---|
| `CLEVER_LANG` | `en` | Language of everything the rep reads (`en` or `ru`). Quotes and drafts stay English: the synthetic deals are English. |
| `DEFAULT_REP` | `demo-sales-rep` | Profile when the client sends no `X-Rep-Id` header |
| `PORT`, `HOST` | `3333`, `127.0.0.1` | HTTP mode only |
| `PUBLIC_URL`, `ALLOWED_HOSTS` | | HTTP mode behind a tunnel |

**Identity is a prototype stand-in.** The profile comes from an optional `X-Rep-Id` header or the
default. That is not authentication. A real deployment takes the user from the connector's OAuth
sign-in. `GET /audit.csv?user=demo-sales-rep` (HTTP mode) exports the audit log.

## How the approval works

1. `prepare_followup_draft` stores an immutable proposal: fields with source line, speaker and
   timestamp, plus the draft. Nothing is written.
2. `approve_and_save_draft` shows the person an approval window with the exact fields, quotes and email
   (an MCP form elicitation). Their answer goes from the app to the server, not through the model.
3. On approval, the server applies the person's edits, records what they changed, and mints a 256-bit
   one-time permission bound to the SHA-256 of the final content, the draft and the user, valid 10
   minutes. Only its hash is stored. The model never receives it.
4. `applyPatch` checks in order: DNC again, quotes again, the permission (exists, unused, unexpired,
   same user, same content), then re-reads the fields and stops if someone changed them. Then it
   writes in one update.
5. `FakeCrm.applyApprovedPatch` and `FakeMailbox.saveApprovedDraft` accept only a receipt created by
   redeeming the permission. The mailbox has no send method.

Without an approval-capable app, step 2 returns a single-use link (10 minutes) to a local page that
does the same thing. The link itself is the credential, and the model sees it.
