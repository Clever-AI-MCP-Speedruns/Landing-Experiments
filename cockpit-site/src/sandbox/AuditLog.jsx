import { useEffect, useRef, useState } from 'react'
import { useLang } from '../i18n/useLang.js'
import { Btn } from '../components/ui.jsx'
import { DEALS } from '../data/deals.js'
import { lineById } from './helpers.js'
import { useStamp } from './useStamp.js'

export default function AuditLog({ audit, onReset }) {
  const headingRef = useRef(null)
  const { t, L, fmtTime } = useLang()
  const stamp = useStamp()
  const [copyLabel, setCopyLabel] = useState(null)
  const [confirming, setConfirming] = useState(false)
  // Announce only new entries: remember the newest id seen and the text captured at that moment,
  // so a language switch does not re-announce, and a keyed node re-announces identical text.
  const [seen, setSeen] = useState(() => ({ id: audit[0]?.id, text: '' }))
  const confirmTimer = useRef(null)
  const timer = useRef(null)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false; clearTimeout(timer.current); clearTimeout(confirmTimer.current) } }, [])

  const copyText = copyLabel === 'ok' ? t('sandbox.auditCopied') : copyLabel === 'fail' ? t('sandbox.auditCopyFail') : null

  const newest = audit[0]
  if (newest && newest.id !== seen.id) {
    setSeen({ id: newest.id, text: newest.actor === 'you' ? message(newest) : '' })
  }

  function message(e) {
    const deal = DEALS.find((d) => d.id === e.dealId)
    const params = Object.fromEntries(Object.entries(e.params || {}).map(([k, v]) => [k, typeof v === 'object' ? '' : String(v)]))
    if (e.type === 'session') {
      params.n = DEALS.length
      params.calls = DEALS.filter((d) => d.source.type === 'call').length
      params.emails = DEALS.filter((d) => d.source.type === 'email' || d.lines.some((l) => l.kind === 'email')).length
    }
    if (deal) {
      params.company = deal.company
      params.contact = deal.contact.name
      if (deal.dnc) params.reason = L(deal.dnc)
      if (e.type === 'conflict' && params.line) {
        const ln = lineById(deal, params.line)
        if (ln) params.choice = `${ln.who} · ${stamp(ln)}`
      }
    }
    return t(`audit.${e.type}`, params)
  }

  // Two-step reset: the first click arms it for 6 seconds (Escape or leaving the button disarms), the second wipes the demo.
  const reset = () => {
    clearTimeout(confirmTimer.current)
    if (!confirming) {
      setConfirming(true)
      confirmTimer.current = setTimeout(() => setConfirming(false), 6000)
      return
    }
    setConfirming(false)
    onReset()
    headingRef.current?.focus()
  }

  const copy = async () => {
    const esc = (v) => `"${String(v).replace(/"/g, '""')}"`
    const rows = [t('sandbox.csv'), ...audit.map((e) => [new Date(e.ts).toISOString(), e.actor, message(e)])]
    try {
      await navigator.clipboard.writeText(rows.map((r) => r.map(esc).join(',')).join('\n'))
      if (!alive.current) return
      setCopyLabel('ok')
    } catch {
      if (!alive.current) return
      setCopyLabel('fail')
    }
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopyLabel(null), 1800)
  }

  return (
    <section aria-labelledby="al-h" className="on-dark overflow-hidden rounded-xl bg-ink-2 text-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div>
          <h2 id="al-h" ref={headingRef} tabIndex={-1} className="text-[15px] font-semibold outline-none">{t('sandbox.auditTitle')}</h2>
          <p className="text-[13px] text-dim-dark">{t('sandbox.auditNote')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn variant="ghostDark" size="sm" onClick={copy}>{copyText || t('sandbox.auditExport')}</Btn>
          <Btn variant="ghostDark" size="sm" onClick={reset} onBlur={() => setConfirming(false)} onKeyDown={(e) => { if (e.key === 'Escape') setConfirming(false) }} className={confirming ? 'border-white bg-white/10 text-white' : ''}>{confirming ? t('sandbox.auditResetConfirm') : t('sandbox.auditReset')}</Btn>
        </div>
        <span className="sr-only" aria-live="polite">{copyText || ''}</span>
        <span className="sr-only" aria-live="polite"><span key={seen.id}>{seen.text}</span></span>
        <span className="sr-only" aria-live="polite">{confirming ? t('sandbox.auditResetConfirm') : ''}</span>
      </header>
      {audit.length === 0 ? (
        <p className="px-4 py-6 text-[14px] text-dim-dark">{t('sandbox.auditEmpty')}</p>
      ) : (
        <div role="log" aria-live="off" aria-labelledby="al-h" tabIndex={0} className="max-h-[240px] overflow-y-auto focus-visible:outline-2 focus-visible:-outline-offset-2">
          <ol className="divide-y divide-white/10">
          {audit.map((e) => (
            <li key={e.id} className="rise grid gap-1 px-4 py-2.5 text-[14px] sm:grid-cols-[60px_minmax(110px,max-content)_minmax(0,1fr)] sm:gap-4">
              <span className="tnum font-mono text-[13px] text-dim-dark sm:pt-0.5">{fmtTime(new Date(e.ts))}</span>
              <span className={`text-[13px] sm:pt-0.5 ${e.actor === 'you' ? 'font-medium text-white' : 'text-dim-dark'}`}>{e.actor === 'you' ? t('sandbox.you') : t('sandbox.system')}</span>
              <span className="text-white/90">{message(e)}</span>
            </li>
          ))}
        </ol>
        </div>
      )}
    </section>
  )
}
