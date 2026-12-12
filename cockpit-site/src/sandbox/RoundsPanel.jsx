import { useEffect, useId, useRef, useState } from 'react'
import { useLang } from '../i18n/useLang.js'
import { Btn } from '../components/ui.jsx'
import { statusOf } from './evaluate.js'
import { CRITICS, MAX_TOTAL_ROUNDS } from './agents/policies.js'
import { continueWithStrategy, newSession, runRounds } from './agents/orchestrator.js'
import { rulesExecutor } from './agents/rules.js'
import { hasAdminToken, liveExecutor, liveStatus } from './agents/live.js'
import StrategistCard from './StrategistCard.jsx'

const BAR = { pass: 'bg-ok', warn: 'bg-warn', fail: 'bg-bad' }
const SEV = { high: 'bg-bad-soft text-bad', medium: 'bg-warn-soft text-warn', low: 'bg-mist text-ink', info: 'bg-mist text-mute' }
const CALLS = new Set(['critic_done', 'revise_done', 'judge_done'])

function Segmented({ label, value, onChange, options, disabled }) {
  const name = useId()
  return (
    <fieldset className="grid min-w-0 gap-1.5" disabled={disabled}>
      <legend className="mb-1.5 text-[13px] font-medium text-mute">{label}</legend>
      <div className="grid gap-1.5 sm:grid-cols-2">
        {options.map((o) => {
          const on = value === o.id
          const off = disabled || o.disabled
          return (
            <label key={o.id} className={`flex min-h-11 cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-[14px] transition-colors has-[:disabled]:cursor-not-allowed has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink ${on ? 'border-ink bg-white shadow-[0_0_0_1px_var(--color-ink)]' : 'border-line bg-white hover:border-ink/40'}`}>
              <input type="radio" className="sr-only" name={name} value={o.id} checked={on} disabled={o.disabled} onChange={() => onChange(o.id)} />
              <span aria-hidden="true" className={`mt-1 grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full border ${on ? 'border-ink' : 'border-mute'} ${off ? 'opacity-55' : ''}`}>{on && <span className="h-2 w-2 rounded-full bg-ink" />}</span>
              <span className="min-w-0"><span className={`block font-medium ${off ? 'text-mute' : ''}`}>{o.label}</span><span className="block text-[13px] text-mute">{o.hint}</span></span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

function Delta({ d, className = '' }) {
  if (d == null) return null
  const tone = d > 0 ? 'text-ok' : d < 0 ? 'text-bad' : 'text-mute'
  return <span className={`tnum text-[13px] font-semibold ${tone} ${className}`}>{d > 0 ? `+${d.toFixed(1)}` : d < 0 ? `−${Math.abs(d).toFixed(1)}` : '±0'}</span>
}

function Msgs({ title, items, say, empty }) {
  return (
    <div className="grid gap-1">
      <p className="text-[13px] font-semibold text-mute">{title}</p>
      {items.length === 0 ? <p className="text-[13px] text-mute">{empty}</p> : (
        <ul className="grid gap-1.5">
          {items.map((m, i) => (
            <li key={i} className="text-[14px]">
              {m.sev && <span className={`mr-1.5 rounded px-1.5 py-px text-[13px] font-medium ${SEV[m.sev] || SEV.low}`}>{m.sevLabel}</span>}
              {say(m)}
              {(m.step || m.human) && (
                <span className="mt-0.5 flex flex-wrap gap-1.5 text-[13px] text-mute">
                  {m.step && <code className="rounded bg-mist px-1.5 font-mono">{m.step}</code>}
                  {m.human && <span className="rounded bg-warn-soft px-1.5 text-warn">{m.humanLabel}</span>}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const CHEVRON = <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" className="shrink-0 text-mute transition-transform group-open:rotate-180"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
const TONE = { pass: 'text-ok', warn: 'text-warn', fail: 'text-bad' }

// One round. Only the latest round starts open, so the timeline scans as a column of scores.
function RoundCard({ r, say, onUse, locked, used, open, useLabel, foreign }) {
  const { t } = useLang()
  return (
    <li className="rounded-xl border border-line bg-white">
      <details className="group/round" open={open}>
        <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3.5 py-2.5 hover:bg-mist/40 sm:px-4 [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 flex-wrap items-center gap-2">
            <span aria-hidden="true" className="tnum grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-[13px] font-semibold text-white">{r.n}</span>
            <span className="text-[15px] font-semibold">{t('rounds.round', { n: r.n })} <span className="font-normal text-mute">· {t(`rounds.kind.${r.kind}`)}</span></span>
            {r.policy !== 'balanced' && <span className="rounded-full bg-mark-soft px-2 py-0.5 text-[13px] font-medium">{t(`rounds.policy.${r.policy}`)}</span>}
          </span>
          <span className="flex items-baseline gap-2">
            {r.delta != null && <span className="text-[13px] text-mute"><Delta d={r.delta} /> {t('rounds.vsPrev', { n: r.n - 1 })}</span>}
            <span className={`tnum text-[24px] leading-none font-semibold tracking-tight ${TONE[statusOf(r.overall)]}`}>{r.overall.toFixed(1)}<span className="sr-only"> / 10</span></span>
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" className="self-center text-mute transition-transform group-open/round:rotate-180"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </span>
        </summary>
        <div className="grid gap-3 border-t border-line px-3.5 py-3.5 sm:px-4">

      {r.revision?.changes?.length > 0 && (
        <div className="rounded-lg bg-mist px-3 py-2">
          <p className="text-[13px] font-semibold">{t('rounds.revised')}</p>
          <ul className="mt-1 grid list-disc gap-0.5 pl-5 text-[14px]">{r.revision.changes.map((c, i) => <li key={i}>{say(c)}</li>)}</ul>
        </div>
      )}

      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {CRITICS.map((c) => (
          <li key={c} className="grid gap-1 rounded-lg border border-line px-2.5 py-2">
            <span className="text-[13px] leading-tight text-mute" title={t(`rounds.critic.${c}.name`)}>{t(`rounds.critic.${c}.short`)}</span>
            <span className="flex items-baseline gap-1.5"><span className="tnum text-[18px] leading-none font-semibold">{r.scores[c].toFixed(1)}</span><Delta d={r.deltas?.[c]} /></span>
            <span className="block h-1 w-full overflow-hidden rounded-full bg-mist" aria-hidden="true"><span className={`block h-full rounded-full ${BAR[statusOf(r.scores[c])]}`} style={{ width: `${r.scores[c] * 10}%` }} /></span>
          </li>
        ))}
      </ul>

      <details className="group rounded-lg border border-line">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-[14px] font-medium hover:bg-mist/60 [&::-webkit-details-marker]:hidden">
          {t('rounds.reasoning')}
          {CHEVRON}
        </summary>
        <div className="grid gap-4 border-t border-line px-3 py-3">
          {CRITICS.map((c) => {
            const cr = r.critiques[c]
            const issues = (cr.issues || []).map((i) => ({ ...i, sevLabel: t(`rounds.sev.${i.sev}`), humanLabel: t('rounds.human') }))
            return (
              <div key={c} className="grid gap-2">
                <p className="flex flex-wrap items-center justify-between gap-2 text-[14px] font-semibold">{t(`rounds.critic.${c}.name`)}<span className="tnum text-[13px] font-medium text-mute">{cr.score.toFixed(1)}/10</span></p>
                {cr.verdict && <p className="text-[14px] text-ink/80">{say(cr.verdict)}</p>}
                <div className="grid gap-3 sm:grid-cols-2">
                  <Msgs title={t('rounds.issues')} items={issues} say={say} empty={t('rounds.none')} />
                  <Msgs title={t('rounds.strengths')} items={cr.strengths || []} say={say} empty={t('rounds.none')} />
                </div>
              </div>
            )
          })}
        </div>
      </details>

      <details className="group rounded-lg border border-line">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-[14px] font-medium hover:bg-mist/60 [&::-webkit-details-marker]:hidden">
          {t('rounds.draft')}
          {CHEVRON}
        </summary>
        <div className="grid gap-3 border-t border-line px-3 py-3">
          {foreign && r.text && <p className="text-[13px] text-mute">{foreign}</p>}
          {r.text ? <p className="text-[14px] leading-relaxed whitespace-pre-wrap">{r.text}</p> : <p className="text-[14px] text-mute">{t('rounds.noDraft')}</p>}
          {r.text && (
            used ? <p role="status" className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-ok">{t('rounds.used')}<Btn size="sm" variant="ghost" onClick={used}>{t('rounds.viewResult')}</Btn></p>
              : <div className="flex flex-wrap items-center gap-2"><Btn size="sm" variant="ghost" disabled={locked} onClick={() => onUse(r)}>{useLabel}</Btn>{locked && <span className="text-[13px] text-mute">{t('rounds.locked')}</span>}</div>
          )}
        </div>
      </details>
        </div>
      </details>
    </li>
  )
}

/**
 * Multi-round review of the current deal: controls, a live progress line, the round timeline and
 * ProductStrategistJudge's verdict. `prepare(start)` returns the starting draft and context;
 * `onSave(dealId, session)` stores the finished session.
 */
export default function RoundsPanel({ deal, session, prepare, onSave, onUse, onResolve, onViewResult, onBusy, locked, hasEdit }) {
  const { t, fmtTime, lang } = useLang()
  const say = (m) => (m == null ? '' : m.text ?? t(m.k, m.p))
  const [engine, setEngine] = useState('rules')
  const [start, setStart] = useState('raw')
  const [live, setLive] = useState(null)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [used, setUsed] = useState(null)
  const abort = useRef(null)
  const heading = useRef(null)
  const inFlight = useRef(false) // state updates are async; a ref blocks a fast double click

  useEffect(() => {
    let on = true
    liveStatus().then((s) => { if (on) setLive(s) })
    return () => { on = false; abort.current?.abort() }
  }, [])

  // The page asks before switching deals while a review runs (switching unmounts this panel).
  useEffect(() => { onBusy?.(Boolean(busy)) }, [busy, onBusy])
  useEffect(() => () => onBusy?.(false), [onBusy])

  const running = busy?.dealId === deal.id
  const view = running && busy.snapshot ? busy.snapshot : session
  const rounds = view?.rounds || []
  const maxed = rounds.length >= MAX_TOTAL_ROUNDS

  const exec = (kind, ctx, signal) => (kind === 'live' ? liveExecutor({ dealId: ctx.deal.id, lang: ctx.lang, explicit: ctx.explicit, say, signal }) : rulesExecutor)

  const go = async (strategy) => {
    if (inFlight.current) return
    inFlight.current = true
    const dealId = deal.id
    const ac = new AbortController()
    abort.current = ac
    setError('')
    setDone('')
    setUsed(null)
    const kind = strategy ? session.engine : engine
    const base = prepare(strategy ? 'current' : start)
    const executor = exec(kind, base.ctx, ac.signal)
    const s = strategy ? structuredClone(session) : { ...newSession({ dealId, engine: kind, model: kind === 'live' ? live?.model : null, start }), lang: base.ctx.lang }
    setBusy({ dealId, kind, strategy: strategy || null, phase: 'critics', n: s.rounds.length + 1, critics: {}, snapshot: strategy ? s : null })
    const onEvent = (type, data, cur) => {
      setBusy((b) => {
        if (!b) return b
        if (type === 'round_start') return { ...b, phase: 'critics', n: data.n, critics: {} }
        if (type === 'critic_done') return { ...b, critics: { ...b.critics, [data.critic]: data.score } }
        if (type === 'round_done') return { ...b, snapshot: { ...cur, rounds: [...cur.rounds] } }
        if (type === 'revise_start') return { ...b, phase: 'revise' }
        if (type === 'judge_start') return { ...b, phase: 'judge' }
        return b
      })
    }
    try {
      if (strategy) await continueWithStrategy(s, strategy, { executor, ctx: base.ctx, onEvent })
      else await runRounds(s, { executor, ctx: base.ctx, text: base.text, settings: base.settings, edited: base.edited, onEvent })
      onSave(dealId, s)
      const first = s.rounds[0]
      const last = s.rounds[s.rounds.length - 1]
      setDone(t('rounds.done', { rounds: last.n, from: first.overall.toFixed(1), to: last.overall.toFixed(1) }))
      requestAnimationFrame(() => heading.current?.focus())
    } catch (err) {
      setError(err?.code || 'server_error')
      if (!err?.code) console.error(err)
    } finally {
      setBusy(null)
      abort.current = null
      inFlight.current = false
    }
  }

  const download = () => {
    const blob = new Blob([JSON.stringify({ deal: deal.id, company: deal.company, ...session }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `review-${deal.id}-${session.id}.json`
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  // Live agents spend the server's Anthropic credits: unless the server opts into public use,
  // they need the admin token from the admin page (kept in this tab's sessionStorage).
  const liveOn = Boolean(live?.live) && (live.access === 'public' || hasAdminToken())
  const liveHint = live?.unreachable ? t('rounds.engineLiveUnreachable') : !live?.live ? t('rounds.engineLiveOff') : liveOn ? t('rounds.engineLiveHint') : t('rounds.engineLiveToken')
  const status = running && (busy.phase === 'judge' ? t('rounds.runningJudge') : busy.phase === 'revise' ? t('rounds.runningRevise', { n: busy.n }) : t('rounds.running', { n: busy.n }))
  const calls = session?.log?.filter((e) => CALLS.has(e.type)).length || 0

  return (
    <div className="grid gap-5">
      <section aria-labelledby="rd-h" className="overflow-hidden rounded-2xl border border-line bg-white">
        <header className="grid gap-1 border-b border-line p-4">
          <h3 id="rd-h" className="text-[16px] font-semibold">{t('rounds.title')}</h3>
          <p className="text-[13px] text-mute">{t('rounds.sub')}</p>
        </header>
        <div className="grid gap-4 p-4">
          <div className="grid gap-4 xl:grid-cols-2">
            <Segmented label={t('rounds.engine')} value={engine} onChange={setEngine} disabled={Boolean(busy)} options={[
              { id: 'rules', label: t('rounds.engineRules'), hint: t('rounds.engineRulesHint') },
              { id: 'live', label: t('rounds.engineLive'), hint: liveHint, disabled: !liveOn },
            ]} />
            <Segmented label={t('rounds.start')} value={start} onChange={setStart} disabled={Boolean(busy)} options={[
              { id: 'raw', label: t('rounds.startRaw'), hint: t('rounds.startRawHint') },
              { id: 'current', label: t('rounds.startCurrent'), hint: t('rounds.startCurrentHint') },
            ]} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Btn onClick={() => go(null)} disabled={Boolean(busy)} aria-busy={running || undefined} className="w-full sm:w-auto">
              {running && <span aria-hidden="true" className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
              {session ? t('rounds.rerun') : t('rounds.run')}
            </Btn>
            {running && busy.kind === 'live' && <Btn variant="ghost" size="sm" onClick={() => abort.current?.abort()}>{t('rounds.stop')}</Btn>}
            <p role="status" aria-live="polite" className="min-w-0 text-[13px] text-mute">{status || done}</p>
          </div>
          {running && busy.phase === 'critics' && (
            <ul aria-hidden="true" className="flex flex-wrap gap-1.5">
              {CRITICS.map((c) => (
                <li key={c} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[13px] ${busy.critics[c] != null ? 'border-ok/30 bg-ok-soft text-ok' : 'border-line text-mute'}`}>
                  {busy.critics[c] == null ? <span className="h-2.5 w-2.5 animate-spin rounded-full border-2 border-mute/40 border-t-mute" /> : <span className="tnum font-semibold">{busy.critics[c].toFixed(1)}</span>}
                  {t(`rounds.critic.${c}.short`)}
                </li>
              ))}
            </ul>
          )}
          {error && <p role="alert" className="rounded-lg border border-bad/30 bg-bad-soft px-3 py-2 text-[14px] text-bad">{t(`rounds.err.${error}`) === `rounds.err.${error}` ? t('rounds.err.server_error') : t(`rounds.err.${error}`)}</p>}
        </div>
      </section>

      {rounds.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-4 py-5 text-[14px] text-mute">{t('rounds.empty', { company: deal.company })}</p>
      ) : (
        <section aria-labelledby="tl-h" className="grid gap-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div className="min-w-0">
              <h3 id="tl-h" ref={heading} tabIndex={-1} className="text-[16px] font-semibold outline-none">{deal.company} · {t('rounds.viewRounds')}</h3>
              {session && <p className="text-[13px] text-mute">{t('rounds.meta', { engine: t(`rounds.engineName.${session.engine}`), calls, time: fmtTime(new Date(session.finishedAt || session.startedAt)) })}</p>}
            </div>
            {session && !running && <Btn variant="ghost" size="sm" onClick={download}>{t('rounds.json')}</Btn>}
          </div>
          <ol className="grid gap-2.5">
            {rounds.map((r, i) => (
              <RoundCard key={r.n} r={r} say={say} open={i === rounds.length - 1} locked={locked || running}
                used={used === r.n ? onViewResult : null}
                useLabel={t(hasEdit ? 'rounds.replaceEdit' : 'rounds.useDraft')}
                foreign={view.lang && view.lang !== lang ? t('rounds.foreign', { lang: view.lang.toUpperCase() }) : ''}
                onUse={(x) => { if (onUse(x, view.engine)) setUsed(x.n) }} />
            ))}
          </ol>
          {view.stop && !running && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-mist px-4 py-3 text-[14px]">
              <span className="min-w-0">{say(view.stop)}</span>
              {view.stop.k === 'rk.stop.human' && <Btn size="sm" variant="ghost" onClick={onResolve}>{t('rounds.goResolve')}</Btn>}
            </div>
          )}
        </section>
      )}

      {/* Stays on screen while the chosen strategy runs, so the decision doesn't vanish under the user. */}
      {view?.strategist && (!running || busy.strategy) && <StrategistCard verdict={view.strategist} say={say} busy={Boolean(busy)} runningId={running ? busy.strategy : null} maxed={maxed} onChoose={(id) => go(id)} />}
    </div>
  )
}
