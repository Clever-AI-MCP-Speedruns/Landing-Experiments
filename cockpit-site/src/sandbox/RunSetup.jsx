import { useLang } from '../i18n/useLang.js'
import { Btn } from '../components/ui.jsx'
import { LENGTHS, sameSettings } from './evaluate.js'
import { TOOL_TRACE } from '../data/deals.js'
import { ScorePill } from './EvalPanel.jsx'

function Toggle({ id, checked, onChange, label, hint, disabled }) {
  return (
    <label htmlFor={id} className={`flex min-h-12 cursor-pointer items-start justify-between gap-3 rounded-lg px-1 py-1.5 ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}>
      <span className="min-w-0">
        <span className="block text-[14px] font-medium">{label}</span>
        <span className="block text-[13px] text-mute">{hint}</span>
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input id={id} type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span aria-hidden="true" className="h-6 w-11 rounded-full bg-line transition-colors peer-checked:bg-ink peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#1d4ed8]" />
        <span aria-hidden="true" className="absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
      </span>
    </label>
  )
}

// Left pane: the request, run parameters for the drafting agent, and the Run button.
export default function RunSetup({ deal, pending, setPending, applied, lastRun, onRun, children }) {
  const { t } = useLang()
  const changed = !sameSettings(pending, applied)
  const noDraft = !deal.draft
  return (
    <div className="grid content-start gap-5">
      <section aria-labelledby="rq-h" className="grid gap-2">
        <h3 id="rq-h" className="text-[13px] font-medium text-mute">{t('sandbox.promptLabel')}</h3>
        <p className="rounded-xl border border-line bg-white px-3 py-2.5 text-[15px] leading-snug">{t('sandbox.prompt')}</p>
        <details className="group rounded-lg text-[13px] text-mute">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-lg px-1 hover:text-ink">
            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" className="transition-transform group-open:rotate-90"><path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {t('sandbox.tools')} ({TOOL_TRACE.length})
          </summary>
          <div className="flex flex-wrap gap-1.5 pt-1 pb-2">{TOOL_TRACE.map((x) => <code key={x} className="rounded-md border border-line bg-white px-1.5 py-0.5 text-[13px] text-ink">{x}</code>)}</div>
        </details>
      </section>

      {children}

      <section aria-labelledby="pr-h" className="grid gap-3 rounded-2xl border border-line bg-white p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 id="pr-h" className="text-[14px] font-semibold">{t('sandbox.paramsTitle')}</h3>
          <span className="text-[13px] text-mute">{deal.company}</span>
        </div>
        <fieldset disabled={noDraft} className="grid gap-2 disabled:opacity-50">
          <legend className="mb-2 text-[13px] font-medium text-mute">{t('sandbox.lengthLabel')}</legend>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-mist p-1">
            {Object.keys(LENGTHS).map((k) => (
              <label key={k} className={`relative flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-md px-1 text-center text-[13px] leading-tight transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#1d4ed8] ${pending.length === k ? 'bg-white font-semibold shadow-[0_1px_2px_rgba(11,13,18,.12)]' : 'text-mute hover:text-ink'}`}>
                <input type="radio" name="len" value={k} checked={pending.length === k} onChange={() => setPending({ ...pending, length: k })} className="sr-only" />
                {t(`sandbox.len.${k}`)}
                <span className="tnum text-[13px] font-normal text-mute">≤{LENGTHS[k]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid divide-y divide-line">
          <Toggle id="opt-cite" checked={pending.cite} disabled={noDraft} onChange={(v) => setPending({ ...pending, cite: v })} label={t('sandbox.optCite')} hint={t('sandbox.optCiteHint')} />
          <Toggle id="opt-ask" checked={pending.ask} disabled={noDraft} onChange={(v) => setPending({ ...pending, ask: v })} label={t('sandbox.optAsk')} hint={t('sandbox.optAskHint')} />
        </div>
        {noDraft && <p className="text-[13px] text-mute">{t('sandbox.noDraftParams')}</p>}
        <div className="grid gap-2 pt-1">
          <Btn onClick={() => onRun(pending)} className="w-full">{t(lastRun ? 'sandbox.rerun' : 'sandbox.run')}</Btn>
          <p className="flex min-h-5 flex-wrap items-center justify-between gap-2 text-[13px] text-mute" aria-live="polite">
            <span>{changed ? t('sandbox.changed') : lastRun ? t('sandbox.lastRun', { label: lastRun.label }) : t('sandbox.notRun')}</span>
            {lastRun && !changed && <ScorePill score={lastRun.overall} />}
          </p>
        </div>
      </section>
    </div>
  )
}
