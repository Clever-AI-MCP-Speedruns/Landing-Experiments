import { useCallback, useEffect, useState } from 'react'
import { useLang } from '../i18n/useLang.js'
import { Btn, Container, H2, Lede } from '../components/ui.jsx'

const TOKEN_KEY = 'cai.adminToken' // sessionStorage only: gone when the tab closes
const STATUSES = ['new', 'contacted', 'qualified', 'pilot', 'won', 'lost', 'spam']
const hostOf = (u) => { try { return u ? new URL(u).hostname : '' } catch { return '' } }
const INPUT = 'min-h-11 rounded-lg border border-line bg-white px-3 text-[16px] sm:text-[15px] focus:border-ink'

function Chip({ on, label, state }) {
  return (
    <span role="listitem" className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium ${on ? 'bg-ok-soft text-ok' : 'bg-mist text-mute'}`}>
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${on ? 'bg-ok' : 'bg-mute/50'}`} />{label}<span className="sr-only">: {state}</span>
    </span>
  )
}

export default function Admin() {
  const { t, lang } = useLang()
  const [token, setToken] = useState(() => { try { return sessionStorage.getItem(TOKEN_KEY) || '' } catch { return '' } })
  const [draft, setDraft] = useState('')
  const [health, setHealth] = useState(null)
  const [leads, setLeads] = useState(null)
  const [total, setTotal] = useState(0)
  const [filter, setFilter] = useState('')
  const [state, setState] = useState('idle') // idle | loading | error
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')

  useEffect(() => {
    fetch('/api/pilots?health').then((r) => r.json()).then(setHealth).catch(() => setHealth({ ok: false }))
  }, [])

  const authed = useCallback((path, init = {}) => fetch(path, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token}` } }), [token])
  const explain = (code) => t(`admin.err.${code}`) === `admin.err.${code}` ? t('admin.err.server_error') : t(`admin.err.${code}`)

  // Every change of token, filter or a Refresh click bumps `nonce`; the list effect refetches.
  const [nonce, setNonce] = useState(0)
  const load = () => { setState('loading'); setError(''); setNonce((n) => n + 1) }

  useEffect(() => {
    if (!token) return undefined
    let live = true
    setState('loading') // oxlint-disable-line react/set-state-in-effect -- a refetch shows its loading state
    authed(`/api/pilots?limit=1000${filter ? `&status=${filter}` : ''}`)
      .then(async (res) => {
        const body = await res.json().catch(() => ({}))
        if (!live) return
        if (!res.ok) {
          if (res.status === 401) { try { sessionStorage.removeItem(TOKEN_KEY) } catch { /* ignore */ } setToken('') }
          setError(body.error || 'server_error')
          setState('error')
          return
        }
        setLeads(body.leads)
        setTotal(body.total)
        setError('')
        setState('idle')
      })
      .catch(() => { if (live) { setError('network'); setState('error') } })
    return () => { live = false }
  }, [authed, filter, token, nonce])

  const signIn = (e) => {
    e.preventDefault()
    const v = draft.trim()
    if (!v) return
    try { sessionStorage.setItem(TOKEN_KEY, v) } catch { /* ignore */ }
    setError('')
    setToken(v)
    setDraft('')
  }
  const signOut = () => {
    try { sessionStorage.removeItem(TOKEN_KEY) } catch { /* ignore */ }
    setToken('')
    setLeads(null)
  }

  const download = async (format) => {
    setBusy(format)
    setError('')
    try {
      const res = await authed(`/api/pilots/export?format=${format}`)
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setError(body.error || 'server_error')
        return
      }
      const blob = await res.blob()
      const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] || `pilot-leads.${format}`
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name })
      document.body.append(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    } catch {
      setError('network')
    } finally {
      setBusy('')
    }
  }

  const setStatus = async (id, status) => {
    const old = leads.find((l) => l.id === id)?.status
    const put = (s) => setLeads((list) => list?.map((l) => (l.id === id ? { ...l, status: s } : l)))
    put(status)
    try {
      const res = await authed('/api/pilots', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, status }) })
      if (res.status === 401) {
        try { sessionStorage.removeItem(TOKEN_KEY) } catch { /* ignore */ }
        setToken('')
        setError('unauthorized')
        return
      }
      if (!res.ok) throw new Error(String(res.status))
    } catch {
      put(old) // roll back only this row
      setError('update_failed')
    }
  }

  const fmt = (iso) => new Date(iso).toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <section className="py-12 lg:py-16">
      <Container wide>
        <p className="text-[13px] font-medium uppercase tracking-wide text-mute">{t('admin.kicker')}</p>
        <H2 as="h1" className="mt-2">{t('admin.title')}</H2>
        <Lede>{t('admin.sub')}</Lede>

        <div role="list" className="mt-6 flex flex-wrap gap-2" aria-label={t('admin.healthLabel')}>
          {health ? (
            <>
              <Chip on={health.storage} label={t('admin.hStorage')} state={t(health.storage ? 'admin.on' : 'admin.off')} />
              <Chip on={health.admin} label={t('admin.hAdmin')} state={t(health.admin ? 'admin.on' : 'admin.off')} />
              <Chip on={health.sheets} label={t('admin.hSheets')} state={t(health.sheets ? 'admin.on' : 'admin.off')} />
            </>
          ) : <span className="text-[14px] text-mute">{t('admin.checking')}</span>}
        </div>
        {health && (!health.storage || !health.admin) && (
          <p className="mt-4 max-w-[70ch] rounded-xl border border-line bg-mist px-4 py-3 text-[14px] leading-relaxed">{t('admin.setupHint')}</p>
        )}

        {!token ? (
          <form onSubmit={signIn} className="mt-8 grid max-w-[520px] gap-3 rounded-2xl border border-line bg-white p-5 sm:p-6">
            <label htmlFor="adm-token" className="text-[14px] font-medium">{t('admin.tokenLabel')}</label>
            <input id="adm-token" type="password" autoComplete="off" spellCheck={false} className={INPUT} value={draft} onChange={(e) => setDraft(e.target.value)} />
            <p className="text-[13px] text-mute">{t('admin.tokenHint')}</p>
            {error && <p role="alert" className="text-[14px] text-bad">{explain(error)}</p>}
            <Btn type="submit" className="w-full sm:w-auto sm:justify-self-start">{t('admin.signIn')}</Btn>
          </form>
        ) : (
          <div className="mt-8 grid gap-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="grid gap-1 text-[13px] font-medium text-mute">
                {t('admin.filter')}
                <select className={INPUT} value={filter} onChange={(e) => setFilter(e.target.value)}>
                  <option value="">{t('admin.all')}</option>
                  {STATUSES.map((s) => <option key={s} value={s}>{t(`admin.st.${s}`)}</option>)}
                </select>
              </label>
              <Btn variant="ghost" onClick={load} disabled={state === 'loading'}>{state === 'loading' ? t('admin.loading') : t('admin.refresh')}</Btn>
              <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
                <Btn onClick={() => download('xlsx')} disabled={!!busy} className="flex-1 sm:flex-none">{busy === 'xlsx' ? t('admin.preparing') : t('admin.xlsx')}</Btn>
                <Btn variant="ghost" onClick={() => download('csv')} disabled={!!busy} className="flex-1 sm:flex-none">{busy === 'csv' ? t('admin.preparing') : t('admin.csv')}</Btn>
                <Btn variant="quiet" onClick={signOut}>{t('admin.signOut')}</Btn>
              </div>
            </div>
            {error && <p role="alert" className="rounded-lg bg-bad-soft px-3 py-2 text-[14px] text-bad">{explain(error)}</p>}
            <p className="text-[14px] text-mute" aria-live="polite">{leads ? t('admin.count', { n: leads.length, total }) : ''}</p>
            {leads && leads.length === 0 && <p className="rounded-xl border border-dashed border-line px-4 py-10 text-center text-[15px] text-mute">{t('admin.empty')}</p>}
            {leads && leads.length > 0 && (
              <div className="overflow-x-auto rounded-2xl border border-line bg-white">
                <table className="w-full min-w-[920px] text-left text-[14px]">
                  <caption className="sr-only">{t('admin.title')}</caption>
                  <thead className="border-b border-line bg-mist text-[13px] text-mute">
                    <tr>{['colDate', 'colContact', 'colCompany', 'colUse', 'colSource', 'colStatus'].map((c) => <th key={c} scope="col" className="px-4 py-2.5 font-medium">{t(`admin.${c}`)}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {leads.map((l) => (
                      <tr key={l.id} className="align-top">
                        <td className="tnum whitespace-nowrap px-4 py-3 text-mute">{fmt(l.created_at)}</td>
                        <td className="px-4 py-3"><div className="font-medium">{l.name || '—'}</div><a className="break-all text-mute underline decoration-line underline-offset-2 hover:text-ink" href={`mailto:${l.email}`}>{l.email}</a></td>
                        <td className="px-4 py-3"><div className="font-medium">{l.company}</div><div className="text-mute">{t(`form.sizes.${l.company_size}`)}{l.role ? ` · ${l.role}` : ''}</div>{l.claude_plan && <div className="text-mute">Claude: {t(`form.plans.${l.claude_plan}`)}</div>}</td>
                        <td className="px-4 py-3">{l.use_case || '—'}{l.crm ? <div className="text-mute">{l.crm}</div> : null}</td>
                        <td className="px-4 py-3 text-mute">{[l.utm_source, l.utm_medium, l.utm_campaign].filter(Boolean).join(' / ') || hostOf(l.referrer) || t('admin.direct')}</td>
                        <td className="px-4 py-3">
                          <label className="sr-only" htmlFor={`st-${l.id}`}>{t('admin.colStatus')}</label>
                          <select id={`st-${l.id}`} className={`${INPUT} min-h-11`} value={l.status} onChange={(e) => setStatus(l.id, e.target.value)}>
                            {STATUSES.map((s) => <option key={s} value={s}>{t(`admin.st.${s}`)}</option>)}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Container>
    </section>
  )
}
