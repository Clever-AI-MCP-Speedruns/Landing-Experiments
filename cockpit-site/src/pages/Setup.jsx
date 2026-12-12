import { useEffect, useRef, useState } from 'react'
import { useLang } from '../i18n/useLang.js'
import { Btn, Container, H2, Lede, Tick } from '../components/ui.jsx'
import AccessForm from '../components/AccessForm.jsx'

import { SECURITY_EMAIL } from '../config.js'

function CopyCode({ code, note }) {
  const { t } = useLang()
  const [label, setLabel] = useState(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setLabel(t('setup.copied')) } catch { setLabel(t('setup.copyFail')) }
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setLabel(null), 1500)
  }
  return (
    <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-1.5">
      <div className="flex min-w-0 items-center gap-2 rounded-lg border border-line bg-mist p-1.5 pl-3">
        <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono text-[13px]">{code}</code>
        <Btn variant="ghost" size="sm" onClick={copy} className="shrink-0">{label || t('setup.copy')}</Btn>
      </div>
      <span className="sr-only" aria-live="polite">{label || ''}</span>
      {note && <p className="text-[13px] text-mute">{note}</p>}
    </div>
  )
}

function Steps() {
  const { t } = useLang()
  return (
    <section className="py-14 lg:py-20">
      <Container>
        <H2>{t('setup.stepsTitle')}</H2>
        <Lede>{t('setup.stepsNote')}</Lede>
        <ol className="mt-10 grid gap-0 border-l-2 border-ink pl-0">
          {t('setup.steps').map((s) => (
            <li key={s.m} className="relative grid grid-cols-[minmax(0,1fr)] gap-1 pb-9 pl-8 last:pb-0 sm:grid-cols-[72px_minmax(0,1fr)] sm:gap-6">
              <span aria-hidden="true" className="absolute -left-[8px] top-1.5 h-3 w-3 rounded-full border-2 border-ink bg-white" />
              <span className="tnum font-mono text-[14px] text-mute sm:pt-0.5">{s.m}</span>
              <div className="min-w-0 max-w-[640px]">
                <h3 className="text-[19px] font-semibold">{s.t}</h3>
                <p className="mt-1 text-[16px] leading-relaxed text-mute">{s.d}</p>
                {s.code && <CopyCode code={s.code} note={s.codeNote} />}
              </div>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  )
}

function Box({ title, desc, children, dark }) {
  return (
    <div className={`rounded-2xl p-5 ${dark ? 'on-dark bg-ink text-white' : 'bg-white ring-1 ring-line'}`}>
      <h3 className="text-[18px] font-semibold">{title}</h3>
      {desc && <p className={`mt-1 text-[14px] ${dark ? 'text-white/70' : 'text-mute'}`}>{desc}</p>}
      {children}
    </div>
  )
}

function FlowArrow() {
  return (
    <div aria-hidden="true" className="flex items-center justify-center py-1 lg:py-0">
      <svg className="rotate-90 text-ink lg:rotate-0" width="40" height="16" viewBox="0 0 40 16"><path d="M2 8h34m-6-5 6 5-6 5" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </div>
  )
}

function Architecture() {
  const { t } = useLang()
  return (
    <section className="border-y border-line bg-mist py-14 lg:py-20">
      <Container>
        <H2>{t('setup.archTitle')}</H2>
        <Lede>{t('setup.archSub')}</Lede>
        <div className="mt-10 grid items-stretch gap-2 lg:grid-cols-[minmax(0,.8fr)_48px_minmax(0,1.1fr)_48px_minmax(0,1fr)]">
          <Box title={t('setup.archClaude')} desc={t('setup.archClaudeD')}>
            <p className="mt-4 rounded-lg bg-mist px-3 py-2 text-[14px]">“{t('heroCard.ask')}”</p>
          </Box>
          <FlowArrow />
          <Box dark title={t('setup.archServer')} desc={t('setup.archServerD')}>
            <ul className="mt-4 grid gap-2">
              {t('setup.archServerItems').map((x) => <li key={x} className="flex items-center gap-2.5 text-[15px]"><span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-white/60" />{x}</li>)}
            </ul>
          </Box>
          <FlowArrow />
          <Box title={t('setup.archSystems')}>
            <ul className="mt-3 divide-y divide-line">
              {t('setup.archSystemsItems').map((x) => (
                <li key={x.n} className="grid py-2.5">
                  <span className="text-[15px] font-medium">{x.n}</span>
                  <span className="text-[13px] text-mute">{x.s}</span>
                </li>
              ))}
            </ul>
          </Box>
        </div>
        <p className="mt-5 max-w-[70ch] text-[14px] text-mute">{t('setup.archStatus')}</p>
      </Container>
    </section>
  )
}

function Security() {
  const { t } = useLang()
  return (
    <section id="security" className="scroll-mt-32 py-14 lg:py-20">
      <Container>
        <H2>{t('setup.secTitle')}</H2>
        <dl className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {t('setup.sec').map((s) => (
            <div key={s.t} className="border-t border-ink pt-4">
              <dt className="text-[18px] font-semibold">{s.t}</dt>
              <dd className="mt-1.5 text-[16px] leading-relaxed text-mute">{s.d}</dd>
            </div>
          ))}
        </dl>

      </Container>
    </section>
  )
}

function Faq() {
  const { t } = useLang()
  return (
    <section id="faq" aria-labelledby="faq-h" className="scroll-mt-32 border-t border-line py-14 lg:py-20">
      <Container className="grid gap-10 lg:grid-cols-[5fr_7fr] lg:gap-16">
        <div>
          <H2 id="faq-h">{t('setup.faqTitle')}</H2>
          <div className="mt-8 rounded-2xl border border-line p-6">
            <h3 className="text-[17px] font-semibold">{t('setup.whoTitle')}</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-mute">{t('setup.whoBody')}</p>
            <p className="mt-4 text-[15px]">{t('setup.secContact')} <a className="font-medium underline decoration-ink/40 decoration-2 underline-offset-4" href={`mailto:${SECURITY_EMAIL}`}>{SECURITY_EMAIL}</a></p>
          </div>
        </div>
        <div className="divide-y divide-line border-y border-line">
          {t('setup.faq').map((f) => (
            <details key={f.q} className="group py-1">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-[17px] font-medium [&::-webkit-details-marker]:hidden">
                {f.q}
                <svg aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-45" width="16" height="16" viewBox="0 0 16 16"><path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
              </summary>
              <p className="max-w-[64ch] pb-5 text-[16px] leading-relaxed text-mute">{f.a}</p>
            </details>
          ))}
        </div>
      </Container>
    </section>
  )
}

export default function Setup() {
  const { t } = useLang()
  return (
    <>
      <section className="border-b border-line">
        <Container className="py-12 lg:py-16">
          <h1 className="max-w-[22ch] text-[36px] leading-[1.05] font-semibold sm:text-[46px] lg:text-[56px]">{t('setup.title')}</h1>
          <Lede>{t('setup.sub')}</Lede>
        </Container>
      </section>
      <Steps />
      <Architecture />
      <Security />
      <Faq />
      <section id="access" className="scroll-mt-32 border-t border-line bg-mist py-14 lg:py-20">
        <Container className="grid gap-10 lg:grid-cols-[minmax(0,.8fr)_minmax(0,1.2fr)] lg:gap-14">
          <div>
            <H2>{t('setup.formTitle')}</H2>
            <Lede>{t('setup.formSub')}</Lede>
            <ul className="mt-6 grid gap-3">
              {t('pilot.points').map((p) => <li key={p} className="flex items-start gap-2.5 text-[16px]"><Tick className="mt-[6px] text-mute" />{p}</li>)}
            </ul>
          </div>
          <AccessForm />
        </Container>
      </section>
    </>
  )
}
