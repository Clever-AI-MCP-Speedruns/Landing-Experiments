// Fallback approval for apps that can't show an approval window: a page the person opens in a
// browser. The link is single-use, unguessable and expires in 10 minutes. Approving there mints
// the one-time permission and uses it on the server, exactly like the approval window; it is
// never shown on the page or to the model.
//
// Known gap (see CLAIMS.md): the link itself is the credential. There is no sign-in, so anyone
// who has the link before it is used can approve. The model sees the link.
import { randomBytes } from 'node:crypto'
import express, { type Router } from 'express'
import { TOKEN_TTL_MS } from './approvals.js'
import { Flows } from './flows.js'
import type { World } from './service.js'
import { defaultLang, fieldLabel, tr, valueText, whenOf, type Lang } from './text.js'

interface Pending {
  user: string
  patchId: string
  expiresAt: number
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const page = (lang: Lang, title: string, body: string) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:720px;margin:2rem auto;padding:0 1rem;color:#111}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:.4rem;text-align:left;vertical-align:top}blockquote{margin:.25rem 0;color:#444;border-left:3px solid #999;padding-left:.5rem}textarea,input[type=text]{width:100%;box-sizing:border-box;font:inherit}label{display:block;margin:.6rem 0}button{font:inherit;padding:.6rem 1.2rem;margin-right:.5rem;cursor:pointer}.warn{background:#fff4ce;padding:.5rem}.sub{color:#555}</style></head><body>${body}</body></html>`

export class ApprovalPages {
  private pending = new Map<string, Pending>()

  constructor(
    private world: World,
    private baseUrl: string | (() => string),
    private lang: Lang = defaultLang(),
  ) {}

  create(user: string, patchId: string): string {
    for (const [k, v] of this.pending) if (v.patchId === patchId) this.pending.delete(k) // a new link replaces older ones
    const id = randomBytes(20).toString('hex') // hex: no '_' or '-' that chat renderers could strip from the end of a link
    this.pending.set(id, { user, patchId, expiresAt: this.world.clock.now() + TOKEN_TTL_MS })
    const base = typeof this.baseUrl === 'function' ? this.baseUrl() : this.baseUrl
    return `${base.replace(/\/$/, '')}/approve/${id}`
  }

  private take(id: string, consume: boolean): Pending | null {
    const p = this.pending.get(id)
    if (!p) return null
    if (this.world.clock.now() > p.expiresAt) {
      this.pending.delete(id)
      return null
    }
    if (consume) this.pending.delete(id)
    return p
  }

  router(): Router {
    const r = express.Router()
    const L = this.lang
    const t = (key: Parameters<typeof tr>[1], p?: Record<string, string | number>) => tr(L, key, p)
    const expired = () => page(L, t('page.expiredTitle'), `<h1>${esc(t('page.expiredTitle'))}</h1><p>${esc(t('page.expired'))}</p>`)
    r.use(express.urlencoded({ extended: false, limit: '64kb' }))
    r.get('/approve/:id', (req, res) => {
      const p = this.take(req.params.id, false)
      if (!p) return void res.status(404).send(expired())
      try {
        const prop = this.world.service.getProposal(p.user, p.patchId)
        const rows = prop.fields
          .map(
            (f) =>
              `<tr><td>${esc(fieldLabel(f.field, L))}</td><td>${esc(valueText(f.field, f.from, L))}</td><td>${f.field === 'Next Step' ? `<input type="text" name="next_step" maxlength="255" value="${esc(f.value)}">` : esc(valueText(f.field, f.value, L))}</td><td>${esc(f.speaker)} (${esc(whenOf(f.sourceTs, L))})<blockquote>${esc(f.quote)}</blockquote></td></tr>`,
          )
          .join('')
        const mail = prop.draft
          ? `<h2>${esc(t('page.mail', { to: prop.draft.to }))}</h2><p class="sub">${esc(t('page.mailNote'))}</p><label>${esc(t('page.subject'))}<input type="text" name="draft_subject" value="${esc(prop.draft.subject)}"></label><label>${esc(t('page.body'))}<textarea name="draft_body" rows="12">${esc(prop.draft.body)}</textarea></label>`
          : ''
        const warn = prop.draft?.warnings.length ? `<div class="warn"><strong>${esc(t('page.warn'))}</strong><ul><li>${esc(t('prep.attach'))}</li></ul></div>` : ''
        res.send(
          page(
            L,
            t('page.title', { company: prop.company }),
            `<h1>${esc(t('page.title', { company: prop.company }))}</h1><p class="sub">${esc(t('page.demo'))}</p>${warn}<form method="post"><h2>${esc(t('page.crm'))}</h2><table><tr><th>${esc(t('page.colField'))}</th><th>${esc(t('page.colNow'))}</th><th>${esc(t('page.colNew'))}</th><th>${esc(t('page.colSource'))}</th></tr>${rows || `<tr><td colspan="4">${esc(t('page.noFields'))}</td></tr>`}</table>${mail}<p><button name="action" value="approve">${esc(t('page.approve'))}</button><button name="action" value="skip">${esc(t('page.skip'))}</button></p></form>`,
          ),
        )
      } catch {
        res.status(404).send(expired())
      }
    })
    r.post('/approve/:id', (req, res) => {
      const p = this.take(req.params.id, true)
      if (!p) return void res.status(404).send(expired())
      const body = (req.body ?? {}) as Record<string, string>
      const flows = new Flows(this.world, p.user, L)
      try {
        const prop = this.world.service.getProposal(p.user, p.patchId)
        if (body.action !== 'approve') {
          flows.declined(prop)
          return void res.send(page(L, t('page.skip'), `<h1>${esc(t('page.skip'))}</h1><p>${esc(t('page.skipped'))}</p>`))
        }
        const out = flows.complete(prop, { next_step: body.next_step, draft_subject: body.draft_subject, draft_body: body.draft_body }, 'approval_page')
        if (out.isError) return void res.status(409).send(page(L, t('page.notWritten'), `<h1>${esc(t('page.notWritten'))}</h1><p>${esc(out.text)}</p>`))
        res.send(page(L, t('page.approved'), `<h1>${esc(t('page.approved'))}</h1><p>${esc(t('page.approvedBody', { done: out.text.replace(/^[^.]*\.\s*/, '') }))}</p>`))
      } catch {
        res.status(409).send(page(L, t('page.notWritten'), `<h1>${esc(t('page.notWritten'))}</h1>`))
      }
    })
    return r
  }
}
