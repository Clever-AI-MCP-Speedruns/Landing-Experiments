import { useLang } from '../i18n/useLang.js'
import { Btn } from '../components/ui.jsx'

const ARROW = { up: '↑', down: '↓', flat: '→' }
const AREA = { scale: 'bg-mist text-ink', monetization: 'bg-mark-soft text-ink', adoption: 'bg-warn-soft text-warn', risk: 'bg-bad-soft text-bad' }

function Check({ pass }) {
  if (pass == null) return <span aria-hidden="true" className="mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full bg-mist text-[13px] leading-none font-semibold text-mute">–</span>
  return pass ? (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" className="mt-0.5 shrink-0 text-ok"><circle cx="10" cy="10" r="9" fill="currentColor" opacity=".14" /><path d="M6 10.5l2.6 2.5L14 7.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
  ) : (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20" className="mt-0.5 shrink-0 text-bad"><circle cx="10" cy="10" r="9" fill="currentColor" opacity=".14" /><path d="M7 7l6 6M13 7l-6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
  )
}

// ProductStrategistJudge's verdict: integrity score, promises vs evidence, bottlenecks and three
// strategic directions. Choosing one runs the next round of the same review under its policy.
export default function StrategistCard({ verdict, say, onChoose, busy, maxed, runningId = null }) {
  const { t } = useLang()
  const v = verdict
  return (
    <section aria-labelledby="st-h" aria-busy={runningId ? 'true' : undefined} className="overflow-hidden rounded-2xl border-2 border-ink bg-white">
      <header className="grid gap-4 bg-ink p-4 text-white sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-5">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-mark">{t('rounds.strat.eyebrow')}</p>
          <h3 id="st-h" className="mt-1 text-[20px] leading-tight font-semibold tracking-tight">{t('rounds.strat.title')}</h3>
          <p className="mt-1 text-[14px] text-dim-dark">{t('rounds.strat.sub')}</p>
        </div>
        <div className="flex items-baseline gap-2 sm:flex-col sm:items-end sm:gap-0">
          <span className="tnum text-[44px] leading-none font-semibold tracking-tight">{v.integrity.toFixed(1)}<span className="text-[18px] font-normal text-dim-dark">/10</span></span>
          <span className="text-[13px] text-dim-dark">{t('rounds.strat.integrity')}</span>
        </div>
      </header>

      <div className="grid gap-5 p-4 sm:p-5">
        <p className="text-[15px] leading-relaxed">{say(v.summary)}</p>

        <div className="grid gap-5 xl:grid-cols-2">
          {v.checks?.length > 0 && (
            <div className="grid content-start gap-2">
              <h4 className="text-[14px] font-semibold">{t('rounds.strat.promises')}</h4>
              <ul className="grid gap-2">
                {v.checks.map((c) => (
                  <li key={c.id} className="flex gap-2.5 text-[14px]">
                    <Check pass={c.pass} />
                    <span className="min-w-0"><span className="font-medium">{say(c.promise)}</span><span className="block text-[13px] text-mute">{say(c.evidence)}</span></span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="grid content-start gap-2">
            <h4 className="text-[14px] font-semibold">{t('rounds.strat.bottlenecks')}</h4>
            <ul className="grid gap-2">
              {v.bottlenecks.map((b, i) => (
                <li key={i} className="grid gap-1 rounded-lg border border-line px-3 py-2 text-[14px]">
                  <span className={`w-fit rounded px-1.5 text-[13px] font-medium ${AREA[b.area] || AREA.scale}`}>{t(`rounds.strat.area.${b.area}`)}</span>
                  <span>{say(b)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="grid gap-3">
          <div>
            <h4 className="text-[16px] font-semibold">{t('rounds.strat.options')}</h4>
            <p className="text-[13px] text-mute">{maxed ? t('rounds.strat.limit') : t('rounds.strat.pick')}</p>
          </div>
          <ul className="grid gap-3 xl:grid-cols-3">
            {v.options.map((o) => {
              const rec = o.id === v.recommended
              return (
                <li key={o.id} className={`grid content-start gap-3 rounded-xl p-4 ${rec ? 'border-2 border-ink bg-mark-soft' : 'border border-line bg-white'}`}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {rec && <span className="rounded-full bg-ink px-2 py-0.5 text-[13px] font-semibold text-white">{t('rounds.strat.recommended')}</span>}
                    {o.active && <span className="rounded-full bg-mist px-2 py-0.5 text-[13px] font-medium">{t('rounds.strat.current')}</span>}
                  </div>
                  <div>
                    <h5 className="text-[15px] leading-snug font-semibold">{say(o.title)}</h5>
                    <p className="mt-1 text-[14px] text-ink/80">{say(o.summary)}</p>
                  </div>
                  {/* The action sits right under the summary, so it is reachable without scrolling past the details. */}
                  {o.active || runningId === o.id ? (
                    <span className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-ok/40 bg-ok-soft px-3.5 text-sm font-medium text-ok">
                      {runningId === o.id
                        ? <span aria-hidden="true" className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-ok/30 border-t-ok" />
                        : <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                      {runningId === o.id ? t('rounds.strat.running') : t('rounds.strat.inUse')}
                    </span>
                  ) : (
                    <Btn size="sm" variant={rec ? 'primary' : 'ghost'} disabled={busy || maxed} onClick={() => onChoose(o.id)} className="w-full">
                      {t('rounds.strat.choose')}
                    </Btn>
                  )}
                  <div className="grid gap-1">
                    <p className="text-[13px] font-semibold text-ok">{t('rounds.strat.pros')}</p>
                    <ul className="grid gap-1 text-[14px]">{o.pros.map((p, i) => <li key={i} className="flex gap-1.5"><span aria-hidden="true" className="font-semibold text-ok">+</span><span>{say(p)}</span></li>)}</ul>
                  </div>
                  <div className="grid gap-1">
                    <p className="text-[13px] font-semibold text-bad">{t('rounds.strat.cons')}</p>
                    <ul className="grid gap-1 text-[14px]">{o.cons.map((p, i) => <li key={i} className="flex gap-1.5"><span aria-hidden="true" className="font-semibold text-bad">−</span><span>{say(p)}</span></li>)}</ul>
                  </div>
                  <div className="grid gap-1">
                    <p className="text-[13px] font-semibold">{t('rounds.strat.metrics')}</p>
                    <ul className="flex flex-wrap gap-1.5">
                      {o.metrics.map((x, i) => (
                        <li key={i} className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[13px] ${x.good === true ? 'bg-ok-soft text-ok' : x.good === false ? 'bg-bad-soft text-bad' : 'bg-mist text-ink'}`}>
                          <span aria-hidden="true" className="font-semibold">{ARROW[x.dir] || ARROW.flat}</span>{say(x.metric)}<span className="sr-only"> {t(`rounds.strat.dir.${x.dir}`)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </li>
              )
            })}
          </ul>
          {v.reason && <p className="rounded-lg bg-mist px-3 py-2 text-[14px]">{say(v.reason)}</p>}
        </div>
      </div>
    </section>
  )
}
