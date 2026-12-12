import { useEffect, useState } from 'react'
import { useLang } from '../i18n/useLang.js'

const TONE = {
  ok: 'bg-ok-soft text-ok',
  blocked: 'bg-bad-soft text-bad',
  rejected: 'bg-mist text-ink',
  skipped: 'bg-mist text-mute',
  waiting: 'bg-warn-soft text-warn',
  running: 'bg-ink text-white',
  queued: 'bg-mist text-mute',
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function StatusBadge({ status }) {
  const { t } = useLang()
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[13px] font-medium whitespace-nowrap ${TONE[status]}`}>
      {status === 'running' && <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-mark" />}
      {t(`sandbox.st.${status}`)}
    </span>
  )
}

function Json({ value }) {
  return (
    <pre className="max-h-56 overflow-auto rounded-lg bg-ink px-3 py-2.5 font-mono text-[13px] leading-relaxed text-white/90">
      {JSON.stringify(value, null, 2)}
    </pre>
  )
}

function Step({ step, index, state }) {
  const { t } = useLang()
  const [open, setOpen] = useState(false)
  const status = state === 'done' ? step.status : state
  const body = `trace-step-${index}`
  return (
    <li className={`rise rounded-xl border bg-white transition-colors ${open ? 'border-ink/30' : 'border-line'}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={body}
        disabled={state !== 'done'}
        onClick={() => setOpen((o) => !o)}
        className="grid min-h-12 w-full grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-mist/60 disabled:cursor-default disabled:hover:bg-transparent"
      >
        <span className="tnum grid h-7 w-7 place-items-center rounded-md border border-line font-mono text-[13px] text-mute">{index + 1}</span>
        <span className="min-w-0">
          <code className="block truncate font-mono text-[14px] font-medium">{step.tool}</code>
          <span className="tnum text-[13px] text-mute">{state === 'done' && step.ms ? t('sandbox.ms', { ms: step.ms }) : state === 'done' ? '—' : ''}</span>
        </span>
        <span className="flex items-center gap-2">
          <StatusBadge status={status} />
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" className={`text-mute transition-transform ${open ? 'rotate-180' : ''} ${state !== 'done' ? 'opacity-0' : ''}`}><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
      </button>
      {open && (
        <div id={body} className="grid gap-3 border-t border-line px-3 py-3 lg:grid-cols-2">
          <div className="grid min-w-0 content-start gap-1.5"><span className="text-[13px] font-medium text-mute">{t('sandbox.args')}</span><Json value={step.args} /></div>
          <div className="grid min-w-0 content-start gap-1.5"><span className="text-[13px] font-medium text-mute">{t('sandbox.result')}</span><Json value={step.result} /></div>
        </div>
      )}
    </li>
  )
}

// Tool-call trace. When streamKey changes (a new run), steps appear one at a time.
export default function TraceInspector({ steps, streamKey, onSee }) {
  const { t } = useLang()
  const [shown, setShown] = useState(steps.length)
  const [key, setKey] = useState(streamKey)
  if (key !== streamKey) {
    setKey(streamKey)
    setShown(reduced() ? steps.length : 0)
  }
  const streaming = shown < steps.length
  useEffect(() => {
    if (!streaming) return
    const id = setTimeout(() => setShown((n) => n + 1), 320)
    return () => clearTimeout(id)
  }, [streaming, shown])

  const total = steps.reduce((a, s) => a + s.ms, 0)
  return (
    <section aria-labelledby="tr-h" className="grid gap-3">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 id="tr-h" className="text-[16px] font-semibold">{t('sandbox.traceTitle')}</h3>
          <p className="text-[13px] text-mute">{t('sandbox.traceSub')}</p>
        </div>
        <span className="tnum text-[13px] text-mute" aria-live="polite">
          {streaming ? t('sandbox.streaming', { n: shown + 1, total: steps.length }) : t('sandbox.traceTotal', { n: steps.length, s: (total / 1000).toFixed(1) })}
        </span>
      </header>
      <ol className="grid gap-2">
        {steps.map((s, i) => (
          <Step key={`${streamKey}-${s.tool}`} step={s} index={i} state={i < shown ? 'done' : i === shown ? 'running' : 'queued'} />
        ))}
      </ol>
      {!streaming && onSee && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onSee('result')} className="inline-flex min-h-11 items-center rounded-lg border border-line bg-white px-3.5 text-[14px] font-medium hover:border-ink">{t('sandbox.seeResult')}</button>
          <button type="button" onClick={() => onSee('eval')} className="inline-flex min-h-11 items-center rounded-lg border border-line bg-white px-3.5 text-[14px] font-medium hover:border-ink">{t('sandbox.seeEval')}</button>
        </div>
      )}
    </section>
  )
}
