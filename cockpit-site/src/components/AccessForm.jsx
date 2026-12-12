import { useEffect, useRef, useState } from 'react'
import { useLang } from '../i18n/useLang.js'
import { Btn } from './ui.jsx'

const FREE = ['gmail.com', 'googlemail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'live.com', 'icloud.com', 'me.com', 'aol.com', 'proton.me', 'protonmail.com', 'gmx.com', 'mail.ru', 'yandex.ru', 'zoho.com']
const ENDPOINT = import.meta.env.VITE_LEAD_ENDPOINT || ''
const INPUT = 'w-full min-h-12 rounded-lg border border-line bg-white px-3.5 text-[16px] text-ink focus:border-ink aria-[invalid=true]:border-bad'

function Field({ id, label, required, children, hint }) {
  const { t } = useLang()
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-[14px] font-medium">
        {label}{required && <span className="ml-1 font-normal text-mute">({t('form.required')})</span>}
      </label>
      {children}
      {hint}
    </div>
  )
}

export default function AccessForm() {
  const { t, lang } = useLang()
  const [v, setV] = useState({ email: '', name: '', company: '', size: '', role: '', crm: '', workflow: '' })
  const [err, setErr] = useState(null) // { key, field }
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(null) // 'qualified' | 'small'

  const okRef = useRef(null)
  const set = (k) => (e) => {
    setV((s) => ({ ...s, [k]: e.target.value }))
    if (err?.field === k) setErr(null)
  }
  const fail = (key, field) => {
    setErr({ key, field })
    document.getElementById(`f-${field}`)?.focus()
  }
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
    const lead = { ...v, email, domain, lang, qualified: v.size !== 's', ts: new Date().toISOString() }
    try {
      const list = JSON.parse(localStorage.getItem('cai.leads') || '[]')
      localStorage.setItem('cai.leads', JSON.stringify([...list, lead].slice(-100)))
    } catch { /* storage unavailable */ }
    if (ENDPOINT) {
      try { await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(lead) }) } catch { /* network */ }
    }
    setSending(false)
    setDone(lead.qualified ? 'qualified' : 'small')
  }

  if (done) {
    return (
      <div role="status" ref={okRef} tabIndex={-1} className="grid gap-3 rounded-2xl border border-line bg-white p-6 outline-none sm:p-8">
        <h3 className="text-[26px] font-semibold">{done === 'qualified' ? t('form.okTitle') : t('form.okSmallTitle')}</h3>
        <p className="text-[16px] leading-relaxed text-mute">{done === 'qualified' ? t('form.okBody') : t('form.okSmallBody')}</p>
        {!ENDPOINT && <p className="rounded-md bg-mist px-3 py-2 text-[13px] text-mute">{t('form.preview')}</p>}
      </div>
    )
  }

  const inv = (f) => (err?.field === f ? 'true' : undefined)
  const desc = (f) => (err?.field === f ? 'form-err' : undefined)
  return (
    <form onSubmit={submit} noValidate className="grid gap-4 rounded-2xl border border-line bg-white p-6 sm:p-8">
      <Field id="f-email" label={t('form.email')} required>
        <input id="f-email" type="email" autoComplete="email" inputMode="email" placeholder={t('form.emailPh')} className={INPUT} value={v.email} onChange={set('email')} aria-invalid={inv('email')} aria-describedby={desc('email')} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="f-name" label={t('form.name')}>
          <input id="f-name" autoComplete="name" className={INPUT} value={v.name} onChange={set('name')} />
        </Field>
        <Field id="f-company" label={t('form.company')} required>
          <input id="f-company" autoComplete="organization" className={INPUT} value={v.company} onChange={set('company')} aria-invalid={inv('company')} aria-describedby={desc('company')} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="f-size" label={t('form.size')} required>
          <select id="f-size" className={INPUT} value={v.size} onChange={set('size')} aria-invalid={inv('size')} aria-describedby={desc('size')}>
            <option value="">{t('form.sizeChoose')}</option>
            {Object.entries(t('form.sizes')).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </Field>
        <Field id="f-role" label={t('form.role')}>
          <select id="f-role" className={INPUT} value={v.role} onChange={set('role')}>
            <option value="">{t('form.sizeChoose')}</option>
            {t('form.roles').map((r, i) => <option key={i} value={i}>{r}</option>)}
          </select>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="f-crm" label={t('form.crm')}>
          <select id="f-crm" className={INPUT} value={v.crm} onChange={set('crm')}>
            <option value="">{t('form.sizeChoose')}</option>
            {t('form.crms').map((r, i) => <option key={i} value={i}>{r}</option>)}
          </select>
        </Field>
        <Field id="f-wf" label={t('form.workflow')}>
          <select id="f-wf" className={INPUT} value={v.workflow} onChange={set('workflow')}>
            <option value="">{t('form.sizeChoose')}</option>
            {t('form.workflows').map((r, i) => <option key={i} value={i}>{r}</option>)}
          </select>
        </Field>
      </div>
      <p id="form-err" aria-live="assertive" className="min-h-5 text-[14px] text-bad">{err ? t(err.key) : ''}</p>
      <div className="flex flex-wrap items-center gap-4">
        <Btn type="submit" disabled={sending} className="w-full sm:w-auto">{sending ? t('form.sending') : t('form.submit')}</Btn>
        <p className="text-[13px] text-mute">{t('form.fine')}</p>
      </div>
    </form>
  )
}
