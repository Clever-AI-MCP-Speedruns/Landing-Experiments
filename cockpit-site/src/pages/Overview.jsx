import { useId, useState } from 'react'
import { useLang } from '../i18n/useLang.js'
import { Arrow, Btn, Container, H2, Lede, Tick } from '../components/ui.jsx'
import AccessForm from '../components/AccessForm.jsx'
import { href } from '../hooks/useRoute.js'
import { DEALS } from '../data/deals.js'
import { fill, lineById, longDate } from '../sandbox/helpers.js'

const DEMO_IDS = ['northpeak', 'tessaract', 'corvid']
const DEMO = DEMO_IDS.map((id) => DEALS.find((d) => d.id === id))

// Above-the-fold product demo: the same synthetic deals as the sandbox, with a working approve step.
function HeroDemo() {
  const { t, L, lang, fmtMoney } = useLang()
  const [active, setActive] = useState(0)
  const [done, setDone] = useState({}) // id -> 'approved' | 'skipped'
  const uid = useId()
  const d = DEMO[active]
  const state = done[d.id]
  const pain = lineById(d, d.pain)
  const rows = d.patch.filter((p) => p.id !== 'pain')
  const ready = rows.filter((p) => !p.conflict)
  const value = (p) => (p.id === 'date' ? longDate(lang, d.due) : L(p.to))
  const set = (s) => setDone((x) => ({ ...x, [d.id]: s }))
  const undo = () => setDone((x) => { const n = { ...x }; delete n[d.id]; return n })
  const onKey = (e) => {
    const n = { ArrowRight: (active + 1) % DEMO.length, ArrowLeft: (active - 1 + DEMO.length) % DEMO.length, Home: 0, End: DEMO.length - 1 }[e.key]
    if (n == null) return
    e.preventDefault()
    setActive(n)
    document.getElementById(`${uid}-t${n}`)?.focus()
  }

  return (
    <figure className="on-light overflow-hidden rounded-2xl bg-white text-ink shadow-[0_0_0_1px_rgba(255,255,255,.12),0_30px_80px_-20px_rgba(0,0,0,.6)]">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5 text-[13px] font-medium">
        <span>{t('common.window')}</span>
        <span className="flex items-center gap-1.5 text-mute"><span aria-hidden="true" className="h-2 w-2 rounded-full bg-ok" />{t('heroCard.live')}</span>
      </div>
      <div className="grid gap-3 p-4 sm:p-5">
        <p className="justify-self-end rounded-2xl rounded-br-md bg-mist px-3.5 py-2 text-[14px]">{t('heroCard.ask')}</p>
        <div role="tablist" aria-label={t('heroCard.dealsLabel')} onKeyDown={onKey} className="flex gap-1 rounded-xl bg-mist p-1">
          {DEMO.map((x, i) => (
            <button
              key={x.id}
              id={`${uid}-t${i}`}
              role="tab"
              type="button"
              aria-selected={i === active}
              aria-controls={`${uid}-panel`}
              tabIndex={i === active ? 0 : -1}
              onClick={() => setActive(i)}
              className={`flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-[13px] font-medium transition-colors ${i === active ? 'bg-white text-ink shadow-sm' : 'text-mute hover:text-ink'}`}
            >
              <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${x.dnc ? 'bg-bad' : x.patch.some((p) => p.conflict) ? 'bg-warn' : 'bg-ok'}`} />
              <span className="truncate">{x.company.split(' ')[0]}</span>
            </button>
          ))}
        </div>

        <div id={`${uid}-panel`} role="tabpanel" tabIndex={0} aria-labelledby={`${uid}-t${active}`} className="grid gap-3 rounded-lg outline-offset-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-line pb-2">
            <span className="text-[16px] font-semibold">{d.company}</span>
            <span className="tnum text-[14px] text-mute">{fmtMoney(d.amount)} · {L(d.stage)}</span>
          </div>

          {d.dnc ? (
            <div className="grid gap-2 rounded-lg border border-bad/30 bg-bad-soft px-3.5 py-3 text-[14px]">
              <span className="font-mono text-[13px] font-semibold text-bad">dnc_guard · {t('heroCard.blocked')}</span>
              <p>{t('heroCard.blockedBody', { who: d.contact.name, reason: L(d.dnc) })}</p>
            </div>
          ) : (
            <>
              <div className="grid gap-1">
                <span className="text-[13px] font-medium text-mute">{t('heroCard.painLabel')} · {pain.who} · {pain.ts}</span>
                <p className="text-[15px] leading-snug"><span className="cite">“{fill(L(pain.text), d, lang)}”</span></p>
              </div>
              <div className="rounded-lg border border-line">
                <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-1.5 text-[13px] font-medium text-mute">
                  <span>{t('heroCard.patchLabel', { n: rows.length })}</span>
                  {state === 'approved' && <span className="text-ok">{t('heroCard.written', { n: ready.length })}</span>}
                </div>
                <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-3 gap-y-1.5 px-3 py-2 text-[14px]">
                  {rows.map((p) => (
                    <div key={p.id} className="contents">
                      <dt className="min-w-0 font-mono text-[13px] leading-6 break-words text-mute">{p.field}</dt>
                      <dd className="min-w-0 font-medium">
                        {p.conflict
                          ? <span className="inline-flex flex-wrap items-center gap-1.5"><span className="rounded bg-warn-soft px-1.5 py-0.5 text-[13px] font-semibold text-warn">{t('heroCard.conflict')}</span><span className="text-[13px] font-normal text-mute">{t('heroCard.conflictBody')}</span></span>
                          : <span className="flex items-start gap-1.5">{state === 'approved' && <Tick className="mt-[5px] text-ok" />}<span className={p.id === 'date' ? 'tnum' : ''}>{value(p)}</span></span>}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </>
          )}

          <div aria-live="polite" className="min-h-6 text-[14px]">
            {state === 'approved' && <p className="text-ok">{t(d.draft ? 'heroCard.approvedMail' : 'heroCard.approvedPatch', { n: ready.length })}</p>}
            {state === 'skipped' && <p className="text-mute">{t('heroCard.skipped')}</p>}
            {!state && !d.dnc && <p className="text-mute">{t('heroCard.approve')}</p>}
            {d.dnc && <p className="text-mute">{t('heroCard.loggedDnc')}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {d.dnc ? (
              <Btn as="a" href={href('sandbox')} variant="ghost" size="sm" className="w-full sm:w-auto">{t('heroCard.review')} <Arrow /></Btn>
            ) : state ? (
              <>
                <Btn variant="ghost" size="sm" onClick={undo}>{t('heroCard.undo')}</Btn>
                <Btn as="a" href={href('sandbox')} variant="quiet" size="sm">{t('heroCard.review')} <Arrow /></Btn>
              </>
            ) : (
              <>
                <Btn size="sm" onClick={() => set('approved')} className="flex-1 sm:flex-none">{t('heroCard.approveBtn', { n: ready.length })}</Btn>
                <Btn variant="ghost" size="sm" onClick={() => set('skipped')}>{t('heroCard.skip')}</Btn>
              </>
            )}
          </div>
        </div>
        <p className="text-[13px] text-mute">{t('common.synthetic')}</p>
      </div>
    </figure>
  )
}

function ProofList({ className = '' }) {
  const { t } = useLang()
  return (
    <ul className={`max-w-[56ch] gap-2 border-t border-white/12 pt-5 text-[14px] text-white/85 ${className}`}>
      {t('hero.proof').map((p) => (
        <li key={p} className="flex items-start gap-2.5"><Tick className="mt-[5px] text-mark" />{p}</li>
      ))}
    </ul>
  )
}

function Hero() {
  const { t } = useLang()
  return (
    <section className="on-dark bg-ink text-white">
      <Container className="grid items-center gap-8 py-9 sm:gap-10 sm:py-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,.95fr)] lg:gap-14 lg:py-20">
        <div>
          <p className="flex items-center gap-2 text-[14px] text-white/70"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full border-2 border-mark" />{t('hero.status')}</p>
          <h1 className="mt-5 text-[34px] leading-[1.05] font-semibold sm:text-[46px] lg:text-[54px]">{t('hero.title')}</h1>
          <p className="mt-5 max-w-[58ch] text-[17px] leading-relaxed text-white/75 sm:text-[18px]">{t('hero.sub')}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Btn as="a" href={href('overview', 'pilot')} variant="mark" className="w-full sm:w-auto">{t('common.requestPilot')} <Arrow /></Btn>
            <Btn as="a" href={href('sandbox')} variant="ghostDark" className="w-full sm:w-auto">{t('common.trySandbox')}</Btn>
          </div>
          <ProofList className="mt-8 hidden sm:grid" />
        </div>
        <HeroDemo />
        {/* On phones the product comes first; the proof points follow it. */}
        <ProofList className="grid sm:hidden" />
      </Container>
    </section>
  )
}

// The gap, shown with the sandbox data: what the CRM holds vs. what the buyer actually said.
function PainArtifact() {
  const { t, L, lang } = useLang()
  const d = DEALS[0]
  const map = lineById(d, d.map)
  const next = d.patch.find((p) => p.id === 'next')
  const date = d.patch.find((p) => p.id === 'date')
  return (
    <figure className="grid gap-3 text-[14px]">
      <div className="rounded-xl border border-line">
        <figcaption className="flex flex-wrap justify-between gap-x-2 gap-y-1 rounded-t-xl border-b border-line bg-mist px-4 py-2 text-[13px] text-mute"><span>{t('pain.crmLabel')} · {d.company}</span><span>{t('pain.crmUpdated')}</span></figcaption>
        <dl className="grid grid-cols-[minmax(0,max-content)_minmax(0,1fr)] gap-x-4 gap-y-1.5 px-4 py-3">
          <dt className="font-mono text-[13px] text-mute">{next.field}</dt><dd>{L(next.from)}</dd>
          <dt className="font-mono text-[13px] text-mute">{date.field}</dt><dd className="font-medium text-warn">{t('pain.empty')}</dd>
        </dl>
      </div>
      <div className="rounded-xl bg-mist px-4 py-3">
        <p className="text-[13px] text-mute">{t('pain.callLabel')} · {map.who} · {map.ts}</p>
        <p className="mt-1 text-[15px] leading-relaxed"><span className="cite">“{fill(L(map.text), d, lang)}”</span></p>
      </div>
    </figure>
  )
}

function Pain() {
  const { t } = useLang()
  return (
    <section className="py-16 lg:py-24">
      <Container>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)] lg:items-center lg:gap-14">
          <div>
            <H2 className="max-w-[22ch]">{t('pain.title')}</H2>
            <Lede>{t('pain.sub')}</Lede>
          </div>
          <PainArtifact />
        </div>
        <div className="mt-10 grid gap-8 md:grid-cols-3 md:gap-0 md:divide-x md:divide-line">
          {t('pain.items').map((it) => (
            <div key={it.t} className="md:px-8 md:first:pl-0 md:last:pr-0">
              <h3 className="text-[20px] leading-snug font-semibold">{it.t}</h3>
              <p className="mt-2 text-[16px] leading-relaxed text-mute">{it.d}</p>
            </div>
          ))}
        </div>
      </Container>
    </section>
  )
}

// A single patch row from the review screen, rendered from the same synthetic data as the sandbox.
function HowSample() {
  const { t, L, lang } = useLang()
  const d = DEALS[0]
  const p = d.patch.find((x) => x.id === 'next')
  const ln = lineById(d, p.line)
  return (
    <figure className="mt-12 overflow-hidden rounded-xl border border-line bg-white">
      <figcaption className="border-b border-line bg-mist px-4 py-2.5 text-[13px] text-mute">{t('how.sample')} · {d.company}</figcaption>
      <div className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(120px,max-content)_minmax(0,1fr)] sm:gap-6">
        <span className="font-mono text-[13px] text-mute sm:pt-0.5">{p.field}</span>
        <div className="grid gap-2">
          <span className="flex flex-wrap items-baseline gap-x-2 text-[15px]">
            <span className="text-mute line-through decoration-mute/60">{L(p.from)}</span>
            <span className="self-center text-mute"><Arrow /></span>
            <span className="font-medium">{L(p.to)}</span>
          </span>
          <p className="text-[15px] leading-relaxed"><span className="cite">“{fill(L(ln.text), d, lang)}”</span></p>
          <span className="font-mono text-[13px] text-mute">{ln.who} · {ln.ts}</span>
        </div>
      </div>
    </figure>
  )
}

function How() {
  const { t } = useLang()
  return (
    <section id="how" className="scroll-mt-28 border-y border-line bg-mist py-14 lg:py-20">
      <Container>
        <H2>{t('how.title')}</H2>
        <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-0">
          {t('how.steps').map((s, i) => (
            <li key={s.t} className="border-t-2 border-ink pt-5 md:pr-8">
              <span className="font-mono text-[13px] text-mute">0{i + 1} · {s.k}</span>
              <h3 className="mt-1 text-[24px] font-semibold tracking-tight">{s.t}</h3>
              <p className="mt-2 max-w-[42ch] text-[16px] leading-relaxed text-mute">{s.d}</p>
            </li>
          ))}
        </ol>
        <HowSample />
      </Container>
    </section>
  )
}

function Compare() {
  const { t } = useLang()
  return (
    <section className="py-16 lg:py-24">
      <Container>
        <H2>{t('compare.title')}</H2>
        <Lede>{t('compare.sub')}</Lede>
        <div className="mt-10 overflow-hidden md:rounded-2xl md:border md:border-line md:bg-white">
          <div className="hidden grid-cols-[190px_minmax(0,1fr)_minmax(0,1fr)] border-b border-line text-[13px] font-medium text-mute md:grid">
            <span className="px-5 py-3">{t('compare.colStep')}</span>
            <span className="px-5 py-3">{t('compare.colOld')}</span>
            <span className="bg-ink px-5 py-3 text-white">{t('compare.colNew')}</span>
          </div>
          <ul className="grid gap-4 md:block md:divide-y md:divide-line">
            {t('compare.rows').map((r) => (
              <li key={r.s} className="grid overflow-hidden rounded-2xl border border-line bg-white pb-0 md:rounded-none md:border-0 md:grid-cols-[190px_minmax(0,1fr)_minmax(0,1fr)]">
                <span className="px-5 pt-4 text-[15px] font-semibold md:py-4">{r.s}</span>
                <span className="px-5 py-2 text-[15px] text-ink/70 md:py-4">
                  <span className="mb-0.5 block text-[13px] font-medium md:hidden">{t('compare.colOld')}</span>{r.o}
                </span>
                <span className="mx-3 mb-3 rounded-lg bg-mist px-3 py-2 text-[15px] text-ink md:m-0 md:rounded-none md:bg-mist md:px-5 md:py-4">
                  <span className="mb-0.5 block text-[13px] font-medium md:hidden">{t('compare.colNew')}</span>{r.n}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </Container>
    </section>
  )
}

function Slider({ id, label, value, min, max, step = 1, unit, onChange }) {
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[14px] font-medium">{label}</label>
        <output htmlFor={id} className="tnum text-[17px] font-semibold">{value}<span className="ml-1 text-[13px] font-normal text-mute">{unit}</span></output>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-11 w-full cursor-pointer rounded-md accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink" />
    </div>
  )
}

// ROI from the visitor's own numbers. No benchmark claims: every input is theirs to change.
function Roi() {
  const { t, lang } = useLang()
  const [reps, setReps] = useState(20)
  const [calls, setCalls] = useState(10)
  const [before, setBefore] = useState(15)
  const [after, setAfter] = useState(5)
  const saved = Math.max(0, before - after)
  const perRepWeek = (calls * saved) / 60
  const teamMonth = Math.round(reps * perRepWeek * 4.33)
  const fte = teamMonth / 160
  const nf = new Intl.NumberFormat(lang === 'ru' ? 'ru-RU' : 'en-US', { maximumFractionDigits: 1 })
  return (
    <section id="roi" className="scroll-mt-28 border-y border-line bg-mist py-16 lg:py-24">
      <Container className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-14">
        <div>
          <H2>{t('roi.title')}</H2>
          <Lede>{t('roi.sub')}</Lede>
          <div className="mt-8 grid gap-5 rounded-2xl border border-line bg-white p-5 sm:p-6">
            <Slider id="roi-reps" label={t('roi.reps')} value={reps} min={1} max={200} unit={t('roi.repsUnit')} onChange={setReps} />
            <Slider id="roi-calls" label={t('roi.calls')} value={calls} min={1} max={40} unit={t('roi.callsUnit')} onChange={setCalls} />
            <Slider id="roi-before" label={t('roi.before')} value={before} min={2} max={45} unit={t('roi.min')} onChange={(n) => { setBefore(n); if (after > n) setAfter(n) }} />
            <Slider id="roi-after" label={t('roi.after')} value={after} min={0} max={before} unit={t('roi.min')} onChange={setAfter} />
          </div>
        </div>
        <div className="grid content-start gap-4 lg:pt-2">
          <div className="on-dark rounded-2xl bg-ink p-6 text-white sm:p-8">
            <p className="text-[14px] text-white/70">{t('roi.result')}</p>
            <p aria-live="polite" aria-atomic="true" className="tnum mt-2 flex flex-wrap items-baseline gap-x-2 text-[56px] leading-none font-semibold sm:text-[72px]">{nf.format(teamMonth)}<span className="text-[20px] font-medium text-white/70">{t('roi.hours')}</span></p>
            <dl className="mt-6 grid gap-3 border-t border-white/12 pt-5 text-[15px] sm:grid-cols-2">
              <div><dt className="text-white/60">{t('roi.perRep')}</dt><dd className="tnum mt-0.5 text-[20px] font-semibold">{nf.format(perRepWeek)} {t('roi.hWeek')}</dd></div>
              <div><dt className="text-white/60">{t('roi.fte')}</dt><dd className="tnum mt-0.5 text-[20px] font-semibold">{nf.format(fte)}</dd></div>
            </dl>
          </div>
          <p className="text-[14px] leading-relaxed text-mute">{t('roi.note')}</p>
          <Btn as="a" href={href('overview', 'pilot')} className="w-full sm:w-auto sm:justify-self-start">{t('roi.cta')} <Arrow /></Btn>
        </div>
      </Container>
    </section>
  )
}

function Trust() {
  const { t } = useLang()
  return (
    <section id="security" className="on-dark scroll-mt-28 bg-ink py-16 text-white lg:py-28">
      <Container className="grid gap-10 lg:grid-cols-[5fr_7fr] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <H2>{t('trust.title')}</H2>
          <p className="mt-4 max-w-[62ch] text-[17px] leading-relaxed text-white/72">{t('trust.sub')}</p>
          <ol className="mt-8 grid gap-2 text-[14px]" aria-label={t('trust.flowLabel')}>
            {t('trust.flow').map((f, i) => (
              <li key={f.n} className="flex items-stretch gap-3">
                <span className="flex w-6 flex-col items-center">
                  <span className={`mt-1.5 h-3 w-3 shrink-0 rounded-full border-2 ${i === 1 ? 'border-mark bg-mark' : 'border-white/60'}`} />
                  {i < 2 && <span aria-hidden="true" className="w-px flex-1 bg-white/25" />}
                </span>
                <span className="pb-3"><span className="font-semibold">{f.n}</span><span className="block text-white/65">{f.d}</span></span>
              </li>
            ))}
          </ol>
          <div className="mt-4"><Btn as="a" href={href('setup', 'security')} variant="ghostDark">{t('trust.cta')} <Arrow /></Btn></div>
        </div>
        <ul className="divide-y divide-white/12 border-y border-white/12">
          {t('trust.items').map((it) => (
            <li key={it.k} className="grid gap-2 py-7 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-x-6">
              <h3 className="text-[22px] leading-snug font-semibold">{it.t}</h3>
              <code className="justify-self-start rounded border border-white/30 px-1.5 py-0.5 font-mono text-[13px] text-white/80 sm:row-start-1 sm:col-start-2 sm:self-center">{it.k}</code>
              <p className="text-[16px] leading-relaxed text-white/72 sm:col-span-2">{it.d}</p>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  )
}

function Pilot() {
  const { t } = useLang()
  return (
    <section id="pilot" className="scroll-mt-28 py-16 lg:py-24">
      <Container className="grid gap-10 lg:grid-cols-[minmax(0,.95fr)_minmax(0,1.05fr)] lg:gap-14">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-mark px-3 py-1 text-[13px] font-semibold text-ink">{t('offer.badge')}</p>
          <H2 className="mt-4">{t('pilot.title')}</H2>
          <Lede>{t('pilot.sub')}</Lede>
          <ol className="mt-8 grid gap-0 border-l-2 border-ink">
            {t('offer.timeline').map((s) => (
              <li key={s.w} className="relative pb-6 pl-6 last:pb-0">
                <span aria-hidden="true" className="absolute -left-[7px] top-1.5 h-3 w-3 rounded-full border-2 border-ink bg-white" />
                <span className="font-mono text-[13px] text-mute">{s.w}</span>
                <p className="mt-0.5 text-[17px] font-semibold">{s.t}</p>
                <p className="mt-1 text-[15px] leading-relaxed text-mute">{s.d}</p>
              </li>
            ))}
          </ol>
          <div className="mt-8 grid gap-6 sm:grid-cols-2">
            <div>
              <h3 className="text-[15px] font-semibold">{t('offer.youGet')}</h3>
              <ul className="mt-3 grid gap-2 text-[15px]">{t('offer.get').map((x) => <li key={x} className="flex gap-2"><Tick className="mt-[5px] text-ok" />{x}</li>)}</ul>
            </div>
            <div>
              <h3 className="text-[15px] font-semibold">{t('never.title')}</h3>
              <ul className="mt-3 grid gap-2 text-[15px]">
                {t('never.items').slice(0, 4).map((it) => (
                  <li key={it} className="flex gap-2">
                    <svg aria-hidden="true" className="mt-[5px] shrink-0 text-bad" width="14" height="14" viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>{it}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
        <div>
          <h3 className="mb-3 text-[20px] font-semibold">{t('setup.formTitle')}</h3>
          <p className="mb-5 text-[15px] text-mute">{t('setup.formSub')}</p>
          <AccessForm idPrefix="pf" />
        </div>
      </Container>
    </section>
  )
}

function Faq() {
  const { t } = useLang()
  const all = t('setup.faq')
  const items = t('faqHome.pick').map((i) => all[i]).filter(Boolean)
  return (
    <section id="faq" className="scroll-mt-28 border-t border-line bg-mist py-16 lg:py-24">
      <Container className="grid gap-10 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)] lg:gap-14">
        <div>
          <H2>{t('faqHome.title')}</H2>
          <Lede>{t('faqHome.sub')}</Lede>
          <a href={href('setup', 'faq')} className="mt-5 inline-flex min-h-11 items-center gap-1.5 text-[15px] font-medium underline decoration-ink/40 decoration-2 underline-offset-4 hover:decoration-ink">{t('faqHome.all')} <Arrow /></a>
        </div>
        <div className="divide-y divide-line border-y border-line">
          {items.map((f) => (
            <details key={f.q} className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-[17px] font-semibold [&::-webkit-details-marker]:hidden">
                {f.q}
                <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-white transition-transform group-open:rotate-45">
                  <svg width="12" height="12" viewBox="0 0 12 12"><path d="M6 1v10M1 6h10" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
                </span>
              </summary>
              <p className="max-w-[68ch] pb-5 text-[16px] leading-relaxed text-mute">{f.a}</p>
            </details>
          ))}
        </div>
      </Container>
    </section>
  )
}

function FinalCta() {
  const { t } = useLang()
  return (
    <section className="on-dark bg-ink py-14 text-white lg:py-20">
      <Container className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="max-w-[24ch] text-[28px] leading-[1.1] font-semibold sm:text-[36px]">{t('finalCta.title')}</h2>
          <p className="mt-3 max-w-[60ch] text-[17px] text-white/72">{t('finalCta.sub')}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Btn as="a" href={href('overview', 'pilot')} variant="mark" className="w-full sm:w-auto">{t('common.requestPilot')} <Arrow /></Btn>
          <Btn as="a" href={href('sandbox')} variant="ghostDark" className="w-full sm:w-auto">{t('common.trySandbox')}</Btn>
        </div>
      </Container>
    </section>
  )
}

export default function Overview() {
  return (<><Hero /><Pain /><How /><Compare /><Roi /><Trust /><Pilot /><Faq /><FinalCta /></>)
}
