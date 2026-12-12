import { useState } from 'react'
import { useLang } from '../i18n/useLang.js'
import { Btn } from '../components/ui.jsx'
import { CRITERIA, sameSettings, statusOf } from './evaluate.js'

const BAR = { pass: 'bg-ok', warn: 'bg-warn', fail: 'bg-bad' }
const PILL = { pass: 'bg-ok-soft text-ok', warn: 'bg-warn-soft text-warn', fail: 'bg-bad-soft text-bad' }

export function ScorePill({ score, className = '' }) {
  const { t } = useLang()
  const st = statusOf(score)
  return (
    <span className={`tnum inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[13px] font-semibold whitespace-nowrap ${PILL[st]} ${className}`}>
      {score.toFixed(1)}<span className="sr-only"> / 10, {t(`ev.status.${st}`)}</span>
    </span>
  )
}

function Meter({ score }) {
  return (
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-mist" aria-hidden="true">
      <span className={`block h-full rounded-full transition-[width] duration-500 ${BAR[statusOf(score)]}`} style={{ width: `${score * 10}%` }} />
    </span>
  )
}

function Section({ title, count, tone, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen)
  const id = `ev-sec-${title.replace(/\W+/g, '-')}`
  return (
    <div className="border-t border-line first:border-t-0">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}
        className="flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left text-[14px] font-semibold hover:bg-mist/60">
        <span className="flex items-center gap-2">{title}<span className={`tnum rounded-full px-1.5 text-[13px] ${tone}`}>{count}</span></span>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" className={`text-mute transition-transform ${open ? 'rotate-180' : ''}`}><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && <div id={id} className="px-4 pb-4">{children}</div>}
    </div>
  )
}

function Settings({ s }) {
  const { t } = useLang()
  return (
    <span className="text-[13px] text-mute">
      {t(`sandbox.len.${s.length}`)} · {t(s.cite ? 'ev.citeOn' : 'ev.citeOff')} · {t(s.ask ? 'ev.askOn' : 'ev.askOff')}
    </span>
  )
}

function Compare({ runs }) {
  const { t, fmtTime } = useLang()
  if (runs.length < 2) {
    return <p className="rounded-xl border border-dashed border-line px-4 py-4 text-[14px] text-mute">{t(runs.length ? 'ev.abOne' : 'ev.abEmpty')}</p>
  }
  const [a, b] = runs
  const rows = [...CRITERIA.map((k) => ({ k, label: t(`ev.crit.${k}.name`), a: a.scores[k], b: b.scores[k] })), { k: 'overall', label: t('ev.overall'), a: a.overall, b: b.overall }]
  return (
    <div className="grid gap-3">
      <div className="grid gap-2 sm:grid-cols-2">
        {[a, b].map((r) => (
          <div key={r.id} className="grid gap-0.5 rounded-xl border border-line px-3 py-2.5">
            <span className="flex items-center justify-between gap-2 text-[14px] font-semibold">{t('ev.run', { label: r.label })}<span className="tnum text-[13px] font-normal text-mute">{fmtTime(new Date(r.ts))}</span></span>
            <Settings s={r.settings} />
          </div>
        ))}
      </div>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[420px] text-left text-[14px]">
          <thead className="bg-mist text-[13px] text-mute">
            <tr><th className="px-3 py-2 font-medium">{t('ev.colCriterion')}</th><th className="px-3 py-2 font-medium">A</th><th className="px-3 py-2 font-medium">B</th><th className="px-3 py-2 font-medium">Δ</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => {
              const d = Math.round((r.b - r.a) * 10) / 10
              return (
                <tr key={r.k} className={r.k === 'overall' ? 'font-semibold' : ''}>
                  <td className="px-3 py-2">{r.label}</td>
                  <td className="tnum px-3 py-2">{r.a.toFixed(1)}</td>
                  <td className="tnum px-3 py-2">{r.b.toFixed(1)}</td>
                  <td className={`tnum px-3 py-2 ${d > 0 ? 'text-ok' : d < 0 ? 'text-bad' : 'text-mute'}`}>{d > 0 ? `+${d.toFixed(1)}` : d.toFixed(1)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {sameSettings(a.settings, b.settings) && <p className="text-[13px] text-mute">{t('ev.abSame')}</p>}
    </div>
  )
}

// Evaluation of the current output, the judge's structured verdict, and A/B comparison of the last two runs.
export default function EvalPanel({ result, runs, onApplyFix, decided }) {
  const { t } = useLang()
  const { scores, notes, overall, verdict, fix } = result
  const tr = (m) => t(m.k, m.p)
  const st = statusOf(overall)
  return (
    <div className="grid gap-5">
      <section aria-labelledby="ev-h" className="overflow-hidden rounded-2xl border border-line bg-white">
        <header className="grid gap-4 border-b border-line p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div>
            <h3 id="ev-h" className="text-[16px] font-semibold">{t('ev.title')}</h3>
            <p className="mt-0.5 text-[13px] text-mute">{t('ev.sub')}</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="tnum text-[40px] leading-none font-semibold tracking-tight">{overall.toFixed(1)}<span className="text-[18px] font-normal text-mute">/10</span></span>
            <span className={`rounded-full px-2.5 py-1 text-[13px] font-semibold ${PILL[st]}`}>{t(`ev.status.${st}`)}</span>
          </div>
        </header>
        <ul className="divide-y divide-line">
          {CRITERIA.map((k) => (
            <li key={k} className="grid gap-2 px-4 py-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold">{t(`ev.crit.${k}.name`)}</p>
                  <p className="text-[13px] text-mute">{t(`ev.crit.${k}.desc`)}</p>
                </div>
                <ScorePill score={scores[k]} />
              </div>
              <Meter score={scores[k]} />
              {notes[k]?.length > 0 && <p className="text-[13px] text-mute">{notes[k].map(tr).join(' · ')}</p>}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="vd-h" className="overflow-hidden rounded-2xl border border-line bg-white">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h3 id="vd-h" className="text-[16px] font-semibold">{t('ev.verdict')}</h3>
          {fix && !decided && <Btn size="sm" onClick={() => onApplyFix(fix)} className="w-full sm:w-auto">{t('ev.applyFix')}</Btn>}
        </header>
        <Section title={t('ev.issues')} count={verdict.issues.length} tone={verdict.issues.length ? 'bg-bad-soft text-bad' : 'bg-mist text-mute'} defaultOpen={verdict.issues.length > 0}>
          {verdict.issues.length === 0 ? <p className="text-[14px] text-mute">{t('ev.noIssues')}</p> : (
            <ul className="grid gap-2">
              {verdict.issues.map((m, i) => (
                <li key={i} className="grid gap-1 rounded-lg border border-line px-3 py-2 text-[14px]">
                  <span>{tr(m)}</span>
                  <span className="flex flex-wrap gap-1.5 text-[13px] text-mute">
                    {m.step && <code className="rounded bg-mist px-1.5 font-mono">{m.step}</code>}
                    {m.crit && <span>{t(`ev.crit.${m.crit}.name`)}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title={t('ev.recs')} count={verdict.recs.length} tone="bg-mist text-ink" defaultOpen={verdict.recs.length > 0}>
          {verdict.recs.length === 0 ? <p className="text-[14px] text-mute">{t('ev.noRecs')}</p> : (
            <ul className="grid list-disc gap-1.5 pl-5 text-[14px]">{verdict.recs.map((m, i) => <li key={i}>{tr(m)}</li>)}</ul>
          )}
        </Section>
        <Section title={t('ev.strengths')} count={verdict.strengths.length} tone="bg-ok-soft text-ok">
          <ul className="grid list-disc gap-1.5 pl-5 text-[14px]">{verdict.strengths.map((m, i) => <li key={i}>{tr(m)}</li>)}</ul>
        </Section>
      </section>

      <section aria-labelledby="ab-h" className="grid gap-3">
        <div>
          <h3 id="ab-h" className="text-[16px] font-semibold">{t('ev.abTitle')}</h3>
          <p className="text-[13px] text-mute">{t('ev.abSub')}</p>
        </div>
        <Compare runs={runs} />
      </section>
    </div>
  )
}
