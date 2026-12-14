# Try it yourself in Claude Desktop (about 3 minutes)

The connector is already added to your Claude Desktop config. It runs on synthetic data: no real CRM,
mailbox or customer is touched, and nothing is ever sent.

## 1. Turn it on

1. **Quit Claude Desktop completely** (tray icon → Quit) and open it again. A plain window close is not enough:
   the app starts connectors only at launch, and it must pick up the latest build.
2. Open a **new chat** (the regular chat works best for the demo; the Code tab works too).
3. Check it is connected: click the **+** / tools icon in the message box (or Settings → Developer). You should see
   `clever-ai-sales` with four actions. If you do not, see "If something is off" below.

## 2. Click through the scenarios

Type these one at a time. You never need a tool name, an ID or a code.

| # | You type | What you should see |
|---|---|---|
| 1 | `Which of my deals went quiet?` | 5 quiet deals. 4 are OK to contact. **Corvid Analytics** is flagged "do not contact" (replied STOP). |
| 2 | `Draft a follow-up for Northpeak Logistics` | The email, footnotes [1] [2] with the customer's exact words, and the CRM update (Next step + date). Nothing is saved yet. |
| 3 | `Approve` | Either an **approval window** (edit the text, click Approve), or a **one-time link**. For the link: copy it *whole* (it ends in letters or digits), open it, click **Approve**, then tell Claude `done`. |
| 4 | `Show the audit log` | One line: what was written, from which quote, when, "Edited before approval: no", and "Integrity check passed". |

Then try the guardrails (this is the part worth filming):

- **Blocked contact:** `Draft a follow-up for Corvid` → "Blocked: replied STOP". No email, no CRM change, and the refusal is logged.
- **Conflicting sources:** `Draft a follow-up for Tessaract Health` → two dates from two sources, the newer one is marked; it asks you to pick 1 or 2 instead of guessing. Reply `2`, then `Approve`.
- **Already done:** say `Approve` again after approving → "This was already saved; nothing more to do."
- **Ready-made scenarios:** in the + menu, pick one of the three one-click scenarios (weekly review, Northpeak check, audit log).

## 3. Start over

The demo data lives in memory. To reset everything (drafts, log, saved fields), quit and reopen Claude Desktop.

## If something is off

| Symptom | Fix |
|---|---|
| No `clever-ai-sales` in the tools list | Quit from the tray and reopen. Then run `npm run e2e:desktop` in `mcp-server/`: if it prints "All checks passed", the server and your config are fine, and the problem is the app. |
| Config check | The app reads `C:\Users\Karen\AppData\Local\Claude-Data\claude_pzs8sxrjxfjjc\claude_desktop_config.json`. It must contain `mcpServers → clever-ai-sales`. `npm run install-desktop` rewrites it (and backs up the old file). |
| Still no connector | Your organization may restrict which connectors are allowed (the app log says "Organization allowlist enabled"). Ask your admin, or try it from the Code tab, where it already works. |
| "Link expired" | Usually a truncated link. Copy the whole address, or ask for a new approval (`Approve`). A link works once and for 10 minutes. |
| Answers are in Russian | Set `"CLEVER_LANG": "en"` in the `env` block of the config and restart. |
| "Draft expired" | Drafts live 15 minutes. Draft it again. |

## What is real and what is not

- Real: quote checking, the do-not-contact check (also re-checked at the moment of writing), one-time approval,
  the hash-chained audit log, and that the connector has no way to send email.
- Not real: the CRM and mailbox are simulated, the deals are synthetic, and the emails and quotes are pre-written
  in the data. There is no real sign-in, and the log lives in memory.
- Not verified: whether your Claude app shows the approval **window** (the standard form prompt). In the Code tab
  it falls back to the one-time link, which works.
