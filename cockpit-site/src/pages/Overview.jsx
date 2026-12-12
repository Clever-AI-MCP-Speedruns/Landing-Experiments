import { useLang } from '../i18n/useLang.js'
import { Arrow, Btn, Container, H2, Lede, Tick } from '../components/ui.jsx'
import { href } from '../hooks/useRoute.js'
import { DEALS } from '../data/deals.js'
import { fill, lineById, longDate } from '../sandbox/helpers.js'

function HeroPreview() {
  const { t, L, lang, fmtMoney } = useLang()
  const d = DEALS[0]
  const pain = lineById(d, d.pain)
  const map = lineById(d, d.map)
  return (
    <figure className="overflow-hidden rounded-2xl bg-white text-ink shadow-[0_0_0_1px_rgba(255,255,255,.12),0_30px_80px_-20px_rgba(0,0,0,.6)]">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5 text-[13px] font-medium">
        <span>{t('common.window')}</span>
        <span className="flex items-center gap-1.5 text-mute">{t('heroCard.live')}</span>
      </div>
      <div className="grid gap-3 p-4 sm:p-5">
        <p className="justify-self-end rounded-2xl rounded-br-md bg-mist px-3.5 py-2 text-[14px]">{t('heroCard.ask')}</p>
        <p className="text-[14px] text-mute">{t('heroCard.found')}</p>
        <div className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
          <span className="text-[16px] font-semibold">{d.company}</span>
          <span className="tnum text-[14px] text-mute">{fmtMoney(d.amount)} · {L(d.stage)}</span>
        </div>
        <div className="grid gap-1">
          <span className="text-[13px] font-medium text-mute">{t('heroCard.painLabel')} · {t('heroCard.source', { time: pain.ts })}</span>
          <p className="text-[15px] leading-snug"><span className="cite">“{L(pain.text)}”</span></p>
        </div>
        <div className="grid gap-1">
          <span className="text-[13px] font-medium text-mute">{t('heroCard.mapLabel')} · {t('heroCard.source', { time: map.ts })}</span>
          <p className="text-[15px] leading-snug"><span className="cite">“{fill(L(map.text), d, lang)}”</span></p>
        </div>
        <div className="rounded-lg border border-line">
          <div className="border-b border-line px-3 py-1.5 text-[13px] font-medium text-mute">{t('heroCard.patchLabel')}</div>
          <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-3 gap-y-1 px-3 py-2 text-[14px]">
            <dt className="font-mono text-mute">{d.patch.find((p) => p.id === 'next').field}</dt><dd className="font-medium">{L(d.patch.find((p) => p.id === 'next').to)}</dd>
            <dt className="font-mono text-mute">{d.patch.find((p) => p.id === 'date').field}</dt><dd className="tnum font-medium">{longDate(lang, d.due)}</dd>
          </dl>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[14px] text-mute">{t('heroCard.approve')}</span>
          <a href={href('sandbox')} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[14px] font-medium text-ink underline decoration-ink/60 decoration-2 underline-offset-4">{t('heroCard.review')} <Arrow /></a>
        </div>
        <p className="-mt-1 text-[13px] text-mute">{t('common.synthetic')}</p>
      </div>
    </figure>
  )
}

function Hero() {
  const { t } = useLang()
  return (
    <section className="on-dark bg-ink text-white">
      <Container className="grid items-center gap-10 py-14 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,.95fr)] lg:gap-14 lg:py-20">
        <div>
          <p className="flex items-center gap-2 text-[14px] text-white/70"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full border-2 border-white/60" />{t('hero.status')}</p>
          <h1 className="mt-5 text-[36px] leading-[1.05] font-semibold sm:text-[46px] lg:text-[52px]">{t('hero.title')}</h1>
          <p className="mt-5 max-w-[60ch] text-[17px] leading-relaxed text-white/72 sm:text-[18px]">{t('hero.sub')}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Btn as="a" href={href('sandbox')} variant="mark" className="w-full sm:w-auto">{t('common.trySandbox')} <Arrow /></Btn>
            <Btn as="a" href={href('setup', 'access')} variant="ghostDark" className="w-full sm:w-auto">{t('common.requestPilot')}</Btn>
          </div>
          <ul className="mt-9 grid max-w-[56ch] gap-2.5 border-t border-white/12 pt-6 text-[15px] text-white/85">
            {t('hero.proof').map((p) => (
              <li key={p} className="flex items-start gap-2.5"><Tick className="mt-[5px] text-white/70" />{p}</li>
            ))}
          </ul>
        </div>
        <HeroPreview />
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

function Trust() {
  const { t } = useLang()
  return (
    <section className="on-dark bg-ink py-16 text-white lg:py-28">
      <Container className="grid gap-10 lg:grid-cols-[5fr_7fr] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <H2>{t('trust.title')}</H2>
          <p className="mt-4 max-w-[62ch] text-[17px] leading-relaxed text-white/72">{t('trust.sub')}</p>
          <div className="mt-6"><Btn as="a" href={href('setup', 'security')} variant="ghostDark">{t('trust.cta')} <Arrow /></Btn></div>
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
    <section className="border-y border-line bg-mist py-14 lg:py-20">
      <Container>
        <H2>{t('how.title')}</H2>
        <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-0">
          {t('how.steps').map((s, i) => (
            <li key={s.t} className="border-t-2 border-ink pt-5 md:pr-8">
              <span className="font-mono text-[13px] text-mute">0{i + 1}</span>
              <h3 className="mt-1 text-[24px] font-semibold tracking-tight">{s.t}</h3>
              <p className="mt-2 max-w-[42ch] text-[16px] leading-relaxed text-mute">{s.d}</p>
            </li>
          ))}
        </ol>
        <HowSample />
        <div className="mt-8"><Btn as="a" href={href('sandbox')} className="w-full sm:w-auto">{t('common.trySandbox')} <Arrow /></Btn></div>
      </Container>
    </section>
  )
}

function NeverAndPilot() {
  const { t } = useLang()
  return (
    <section className="py-16 lg:py-24">
      <Container className="grid gap-10 lg:grid-cols-2 lg:gap-14">
        <div>
          <H2>{t('never.title')}</H2>
          <ul className="mt-8 divide-y divide-line border-y border-line">
            {t('never.items').map((it) => (
              <li key={it} className="flex items-start gap-3 py-4 text-[17px]">
                <svg aria-hidden="true" className="mt-1 shrink-0 text-bad" width="16" height="16" viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                {it}
              </li>
            ))}
          </ul>
        </div>
        <div className="on-dark rounded-2xl bg-ink p-7 text-white sm:p-10">
          <h2 className="text-[30px] leading-[1.1] font-semibold sm:text-[36px] lg:text-[40px]">{t('pilot.title')}</h2>
          <p className="mt-4 text-[17px] leading-relaxed text-white/72">{t('pilot.sub')}</p>
          <ul className="mt-6 grid gap-3">
            {t('pilot.short').map((p) => <li key={p} className="flex items-start gap-2.5 text-[16px]"><Tick className="mt-[6px] text-white/70" />{p}</li>)}
          </ul>
          <div className="mt-8 flex flex-wrap gap-3">
            <Btn as="a" href={href('setup', 'access')} variant="mark" className="w-full sm:w-auto">{t('common.requestPilot')} <Arrow /></Btn>
            <Btn as="a" href={href('setup')} variant="ghostDark" className="w-full sm:w-auto">{t('common.seeSetup')}</Btn>
          </div>
        </div>
      </Container>
    </section>
  )
}

export default function Overview() {
  return (<><Hero /><Pain /><How /><Compare /><Trust /><NeverAndPilot /></>)
}
