// MCP adapter: one McpServer per connected session, bound to the user who opened it.
// What a salesperson sees in Claude: four plain actions and three ready-made scenarios.
// Everything technical (proposals, one-time approval permission, cache, audit chain) stays inside
// the server; see flows.ts for the actions and text.ts for every word the person reads.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'
import type { ApprovalPages } from './approvalPage.js'
import { Flows, type FlowResult } from './flows.js'
import type { ApprovalEdits, World } from './service.js'
import { defaultLang, tr, type Lang } from './text.js'

export interface SessionOptions {
  user: string
  /** Fallback for clients that cannot show an approval window: a page a person opens to approve. */
  approvalPages?: ApprovalPages
  lang?: Lang
}

// Some clients (Claude Desktop's Code tab) pass only structuredContent to the model and drop the text,
// so the text the person must see (sources, the approval link) travels in the data as well.
const asResult = (r: FlowResult): CallToolResult => ({
  content: [{ type: 'text', text: r.text }],
  structuredContent: { message_for_user: r.text, ...r.data },
  ...(r.isError ? { isError: true } : {}),
})

export function createMcpServer(world: World, opts: SessionOptions): McpServer {
  const { audit } = world
  const user = opts.user
  const lang = opts.lang ?? defaultLang()
  const t = (key: Parameters<typeof tr>[1]) => tr(lang, key)
  const flows = new Flows(world, user, lang)

  const server = new McpServer({ name: 'clever-ai-mcp', version: '0.2.0' }, { instructions: t('server.instructions') })

  // Every action is logged before it runs.
  const logged = (tool: string, fn: () => CallToolResult | Promise<CallToolResult>) => async (): Promise<CallToolResult> => {
    audit.append({ user, event: 'tool_call', tool })
    try {
      return await fn()
    } catch (e) {
      return asResult(flows.fail(e))
    }
  }

  // ---- the four actions -------------------------------------------------------------------

  server.registerTool(
    'review_quiet_deals',
    {
      title: t('tool.review.title'),
      description: t('tool.review.desc'),
      inputSchema: { min_idle_days: z.number().int().min(1).max(365).optional().describe(t('tool.review.days')) },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (args) => logged('review_quiet_deals', () => asResult(flows.reviewQuietDeals(args.min_idle_days)))(),
  )

  server.registerTool(
    'prepare_followup_draft',
    {
      title: t('tool.prepare.title'),
      description: t('tool.prepare.desc'),
      inputSchema: {
        company: z.string().min(1).max(100).describe(t('tool.prepare.company')),
        date_option: z.number().int().min(1).max(2).optional().describe(t('tool.prepare.option')),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (args) => logged('prepare_followup_draft', () => asResult(flows.prepareFollowupDraft(args.company, args.date_option)))(),
  )

  server.registerTool(
    'approve_and_save_draft',
    {
      title: t('tool.approve.title'),
      description: t('tool.approve.desc'),
      inputSchema: { company: z.string().max(100).optional().describe(t('tool.approve.company')) },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args, extra) =>
      logged('approve_and_save_draft', async () => {
        const target = flows.approvalTarget(args.company)
        if ('result' in target) return asResult(target.result)
        const p = target.proposal
        if (p.status === 'applied') {
          const already = p.reported === true // approved on the link page and not yet reported here: say Done, not "already"
          p.reported = true
          return asResult(flows.doneResult(p, already))
        }

        const viaLink = () =>
          opts.approvalPages
            ? asResult(flows.linkResult(opts.approvalPages.create(user, p.id)))
            : asResult({ text: t('err.approval_unavailable'), data: { ok: false, stopped_by: 'approval_unavailable' }, isError: true })
        // An empty elicitation capability means form support (spec back-compat); url-only clients can't show the form.
        const elic = server.server.getClientCapabilities()?.elicitation as { form?: object; url?: object } | undefined
        if (!(elic && (elic.form || !elic.url))) return viaLink()

        const labels = flows.formLabels()
        const properties: Record<string, object> = {}
        const next = p.fields.find((f) => f.field === 'Next Step')
        if (next) properties.next_step = { type: 'string', title: labels.next, default: next.value, maxLength: 255 }
        if (p.draft) {
          properties.draft_subject = { type: 'string', title: labels.subject, default: p.draft.subject }
          properties.draft_body = { type: 'string', title: labels.body, default: p.draft.body }
        }
        let answer
        try {
          answer = await server.server.elicitInput({ mode: 'form', message: flows.approvalMessage(p), requestedSchema: { type: 'object', properties: properties as never } }, { signal: extra.signal })
        } catch (e) {
          if (extra.signal?.aborted) throw e
          return viaLink() // the app declared forms but could not show one: use the link instead
        }
        if (answer.action === 'decline') return asResult(flows.declined(p))
        if (answer.action !== 'accept') return asResult(flows.cancelled(p))
        const c = (answer.content ?? {}) as Record<string, unknown>
        const edits: ApprovalEdits = {
          next_step: typeof c.next_step === 'string' ? c.next_step : undefined,
          draft_subject: typeof c.draft_subject === 'string' ? c.draft_subject : undefined,
          draft_body: typeof c.draft_body === 'string' ? c.draft_body : undefined,
        }
        // The one-time permission is minted from the person's click and used right here; the model never sees it.
        return asResult(flows.complete(p, edits, 'approve_and_save_draft'))
      })(),
  )

  server.registerTool(
    'view_audit_log',
    {
      title: t('tool.audit.title'),
      description: t('tool.audit.desc'),
      inputSchema: { company: z.string().max(100).optional().describe(t('tool.audit.company')) },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (args) => logged('view_audit_log', () => asResult(flows.viewAuditLog(args.company)))(),
  )

  // ---- three ready-made scenarios (shown as one-click choices in the client) ----------------

  const scenario = (name: string, key: 'weekly' | 'northpeak' | 'audit') =>
    server.registerPrompt(
      name,
      { title: t(`prompt.${key}.title`), description: t(`prompt.${key}.desc`) },
      () => ({ messages: [{ role: 'user' as const, content: { type: 'text' as const, text: t(`prompt.${key}.text`) } }] }),
    )
  scenario('weekly_quiet_deals', 'weekly')
  scenario('check_northpeak', 'northpeak')
  scenario('approved_actions_log', 'audit')

  return server
}
