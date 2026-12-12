import { useLang } from '../i18n/useLang.js'
import { Arrow } from '../components/ui.jsx'
import { longDate, lineById } from './helpers.js'
import { useStamp } from './useStamp.js'

function SourceBtn({ deal, id, onLine }) {
  const stamp = useStamp()
  const ln = lineById(deal, id)
  return (
    <button type="button" onClick={() => onLine(id)} className="inline-flex min-h-11 items-center rounded-md bg-mark-soft px-2 font-mono text-[13px] text-ink hover:bg-mark sm:min-h-8">
      {ln.who.split(' ')[0]} · {stamp(ln)}
    </button>
  )
}

const ROW = 'grid gap-2 px-4 py-3 sm:grid-cols-[minmax(130px,max-content)_minmax(0,1fr)] sm:gap-5'

function ConflictRow({ deal, p, choice, onChoose, onLine, locked }) {
  const { t, lang } = useLang()
  const name = `conflict-${deal.id}-${p.id}`
  return (
    <fieldset className="grid min-w-0 gap-2" disabled={locked}>
      <legend className="sr-only">{p.field}</legend>
      <p className="rounded-md bg-warn-soft px-2.5 py-1.5 text-[13px] text-warn">{t('sandbox.conflict')}</p>
      {p.conflict.map((c, i) => {
        const id = `${name}-${i}`
        const on = choice === i
        return (
          <div key={c.line} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-1 ${on ? 'border-ink bg-mist' : 'border-line'}`}>
            <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center gap-2.5">
              <input id={id} type="radio" name={name} checked={on} onChange={() => onChoose(p.id, i, c.line)} className="h-4 w-4 accent-[#0b0d12]" />
              <span className="tnum text-[15px] font-medium">{longDate(lang, deal[c.toDue])}</span>
              {p.preferred === i && <span className="rounded bg-ink px-1.5 py-0.5 text-[13px] font-medium text-white">{t('sandbox.newer')}</span>}
              <span className="sr-only">{t('sandbox.conflictPick')}</span>
            </label>
            <SourceBtn deal={deal} id={c.line} onLine={onLine} />
          </div>
        )
      })}
    </fieldset>
  )
}

export default function PatchTable({ deal, choices = {}, onChoose, onLine, locked }) {
  const { t, L, lang } = useLang()
  return (
    <section aria-labelledby="pt-h" className="rounded-xl border border-line bg-white">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3">
        <h3 id="pt-h" className="text-[14px] font-semibold">{t('sandbox.patchTitle')}</h3>
        <span className="text-[13px] text-mute">{t('sandbox.patchObject')}</span>
      </header>
      <ul className="divide-y divide-line">
        {deal.patch.map((p) => (
          <li key={p.id} className={ROW}>
            <span className="font-mono text-[13px] text-mute sm:pt-1">{p.field}</span>
            {p.conflict ? (
              <ConflictRow deal={deal} p={p} choice={choices[p.id]} onChoose={onChoose} onLine={onLine} locked={locked} />
            ) : (
              <div className="grid min-w-0 gap-1.5">
                <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[15px]">
                  <span className="text-mute line-through decoration-mute/60">{p.from ? L(p.from) : '—'}</span>
                  <Arrow size={14} className="shrink-0 self-center text-mute" />
                  <span className="font-medium">{p.toDue ? longDate(lang, deal[p.toDue]) : L(p.to)}</span>
                </span>
                <span><SourceBtn deal={deal} id={p.line} onLine={onLine} /></span>
              </div>
            )}
          </li>
        ))}
        <li className={ROW}>
          <span className="font-mono text-[13px] text-mute sm:pt-0.5">StageName</span>
          <span className="text-[14px]"><span className="font-medium">{L(deal.stage)}</span> · <span className="text-mute">{t('sandbox.noChangeWhy')}</span></span>
        </li>
      </ul>
    </section>
  )
}
