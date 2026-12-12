import { useEffect, useRef, useState } from 'react'
import { useLang } from '../i18n/useLang.js'
import { getAttribution } from '../lib/attribution.js'
import { Btn } from './ui.jsx'

const FREE = ['gmail.com', 'googlemail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'live.com', 'icloud.com', 'me.com', 'aol.com', 'proton.me', 'protonmail.com', 'gmx.com', 'mail.ru', 'yandex.ru', 'zoho.com']
// Stored values are language-independent; keep in sync with server/leads.js.
const ROLE_VALUES = ['VP / Head of Sales', 'Head of RevOps / Sales Ops', 'SDR / BDR manager', 'Account executive', 'IT / Security', 'Other']
const CRM_VALUES = ['Salesforce', 'HubSpot', 'Dynamics 365', 'Other']
const USE_CASE_VALUES = ['Post-call follow-ups', 'Stalled deals', 'CRM hygiene with citations']
const PLANS = ['team', 'enterprise', 'none', 'unsure'] // the connector needs Claude Team or Enterprise
const ENDPOINT = import.meta.env.VITE_LEAD_ENDPOINT || '/api/pilots'
const INPUT = 'w-full min-h-12 rounded-lg border border-line bg-white px-3.5 text-[16px] text-ink focus:border-ink aria-[invalid=true]:border-bad'
const SERVER_FIELD = { email: 'email', company: 'company', size: 'size' }
const SERVER_ERR = { invalid_email: 'form.errEmail', personal_email: 'form.errPersonal', required: 'form.errRequired', rate_limited: 'form.errRate' }

function Field({ id, label, required, children }) {
  const { t } = useLang()
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-[14px] font-medium">
        {label}{required && <span className="ml-1 font-normal text-mute">({t('form.required')})</span>}
      </label>
      {children}
    </div>
  )
}

function saveLocal(lead) {
  try {
    const list = JSON.parse(localStorage.getItem('cai.leads') || '[]')
    localStorage.setItem('cai.leads', JSON.stringify([...list, { ...lead, ts: new Date().toISOString() }].slice(-100)))
  } catch { /* storage unavailable */ }
}

export default function AccessForm({ idPrefix = 'f' }) {
  const { t, lang } = useLang()
  const [v, setV] = useState({ email: '', name: '', company: '', size: '', plan: '', role: '', crm: '', workflow: '', website: '' })
  const [err, setErr] = useState(null) // { key, field? }
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(null) // { kind: 'created' | 'small', local: boolean }
  const started = useRef(0)
  const okRef = useRef(null)
  const id = (f) => `${idPrefix}-${f}`

  const set = (k) => (e) => {
    setV((s) => ({ ...s, [k]: e.target.value }))
    if (err?.field === k) setErr(null)
  }
  const fail = (key, field) => {
    setErr({ key, field })
    if (field) document.getElementById(id(field))?.focus()
  }
  useEffect(() => { started.current = Date.now() }, [])
  useEffect(() => { if (done) okRef.current?.focus() }, [done])

  const submit = async (e) => {
    e.preventDefault()
    if (sending) return
    const email = v.email.trim().toLowerCase()
    const domain = email.split('@')[1] || ''
    if (!/^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(email)) return fail('form.errEmail', 'email')
    if (FREE.includes(domain)) return fail('form.errPersonal', 'email')
    if (!v.company.trim() || !v.size) return fail('form.errRequired', !v.company.trim() ? 'company' : 'size')
    setErr(null)
    setSending(true)
    const lead = {
      email,
      name: v.name.trim(),
      company: v.company.trim(),
      size: v.size,
      role: ROLE_VALUES[v.role] ?? null,
      crm: CRM_VALUES[v.crm] ?? null,
      use_case: USE_CASE_VALUES[v.workflow] ?? null,
      claude_plan: PLANS.includes(v.plan) ? v.plan : null,
      lang,
      website: v.website,
      elapsed: Date.now() - started.current,
      ...getAttribution(),
    }
    const small = v.size === 's'
    try {
      const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(lead), signal: AbortSignal.timeout(20_000) })
      const body = await res.json().catch(() => ({}))
      if (res.ok && body.ok) {
        setDone({ kind: small ? 'small' : 'created', local: false })
      } else if (res.status === 503 && body.error === 'not_configured') {
        // Preview deployments without a database: keep the request in this browser and say so.
        saveLocal(lead)
        setDone({ kind: small ? 'small' : 'created', local: true })
      } else if (SERVER_ERR[body.error]) {
        fail(SERVER_ERR[body.error], SERVER_FIELD[body.field])
      } else {
        fail('form.errServer')
      }
    } catch {
      fail('form.errNetwork')
    } finally {
      setSending(false)
    }
  }

  if (done) {
    const k = done.kind
    // Without a connected backend nothing reaches the team: say so instead of promising a reply.
    if (done.local) {
      return (
        <div role="status" ref={okRef} tabIndex={-1} className="grid gap-3 rounded-2xl border border-warn/30 bg-white p-6 text-ink outline-none sm:p-8">
          <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-full bg-warn-soft text-[18px] font-semibold text-warn">!</span>
          <h3 className="text-[26px] font-semibold">{t('form.localTitle')}</h3>
          <p className="text-[16px] leading-relaxed text-mute">{t('form.preview')}</p>
        </div>
      )
    }
    return (
      <div role="status" ref={okRef} tabIndex={-1} className="grid gap-3 rounded-2xl border border-line bg-white p-6 text-ink outline-none sm:p-8">
        <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-full bg-ok-soft text-ok">
          <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><path d="M3 8.5l3 3 7-7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
        <h3 className="text-[26px] font-semibold">{t(k === 'small' ? 'form.okSmallTitle' : 'form.okTitle')}</h3>
        <p className="text-[16px] leading-relaxed text-mute">{t(k === 'small' ? 'form.okSmallBody' : 'form.okBody')}</p>
        {k === 'created' && (
          <ol className="grid gap-2 border-t border-line pt-4 text-[15px]">
            {t('form.next').map((s, i) => <li key={s} className="flex gap-3"><span className="tnum font-mono text-[13px] text-mute">0{i + 1}</span>{s}</li>)}
          </ol>
        )}
      </div>
    )
  }

  const inv = (f) => (err?.field === f ? 'true' : undefined)
  const desc = (f) => (err?.field === f ? id('err') : undefined)
  return (
    <form onSubmit={submit} noValidate aria-busy={sending} className="relative grid gap-4 rounded-2xl border border-line bg-white p-6 text-ink sm:p-8">
      <Field id={id('email')} label={t('form.email')} required>
        <input id={id('email')} type="email" autoComplete="email" inputMode="email" placeholder={t('form.emailPh')} className={INPUT} value={v.email} onChange={set('email')} aria-invalid={inv('email')} aria-describedby={desc('email')} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={id('name')} label={t('form.name')}>
          <input id={id('name')} autoComplete="name" className={INPUT} value={v.name} onChange={set('name')} />
        </Field>
        <Field id={id('company')} label={t('form.company')} required>
          <input id={id('company')} autoComplete="organization" className={INPUT} value={v.company} onChange={set('company')} aria-invalid={inv('company')} aria-describedby={desc('company')} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={id('size')} label={t('form.size')} required>
          <select id={id('size')} className={INPUT} value={v.size} onChange={set('size')} aria-invalid={inv('size')} aria-describedby={desc('size')}>
            <option value="">{t('form.sizeChoose')}</option>
            {Object.entries(t('form.sizes')).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </Field>
        <Field id={id('plan')} label={t('form.plan')}>
          <select id={id('plan')} className={INPUT} value={v.plan} onChange={set('plan')} aria-describedby={id('plan-hint')}>
            <option value="">{t('form.sizeChoose')}</option>
            {PLANS.map((p) => <option key={p} value={p}>{t(`form.plans.${p}`)}</option>)}
          </select>
          <span id={id('plan-hint')} className="text-[13px] text-mute">{t('form.planHint')}</span>
        </Field>
      </div>
      {/* Role and CRM route the request to the right engineer, so they stay visible. */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={id('role')} label={t('form.role')}>
          <select id={id('role')} className={INPUT} value={v.role} onChange={set('role')}>
            <option value="">{t('form.sizeChoose')}</option>
            {t('form.roles').map((r, i) => <option key={i} value={i}>{r}</option>)}
          </select>
        </Field>
        <Field id={id('crm')} label={t('form.crm')}>
          <select id={id('crm')} className={INPUT} value={v.crm} onChange={set('crm')}>
            <option value="">{t('form.sizeChoose')}</option>
            {t('form.crms').map((r, i) => <option key={i} value={i}>{r}</option>)}
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field id={id('wf')} label={t('form.workflow')}>
            <select id={id('wf')} className={INPUT} value={v.workflow} onChange={set('workflow')}>
              <option value="">{t('form.sizeChoose')}</option>
              {t('form.workflows').map((r, i) => <option key={i} value={i}>{r}</option>)}
            </select>
          </Field>
        </div>
      </div>
      {/* Honeypot: hidden from people and assistive tech; bots that fill every field are dropped. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor={id('website')}>Leave this field empty</label>
        {/* Non-semantic name and no autocomplete, so browsers and password managers don't fill it. */}
        <input id={id('website')} name="hp_f7" type="text" tabIndex={-1} autoComplete="off" data-1p-ignore data-lpignore="true" value={v.website} onChange={set('website')} />
      </div>
      <p id={id('err')} aria-live="assertive" className="min-h-5 text-[14px] text-bad">{err ? t(err.key) : ''}</p>
      <div className="flex flex-wrap items-center gap-4">
        <Btn type="submit" disabled={sending} className="w-full sm:w-auto">
          {sending && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
          {sending ? t('form.sending') : t('form.submit')}
        </Btn>
        <p className="text-[13px] text-mute">{t('form.fine')}</p>
      </div>
    </form>
  )
}
