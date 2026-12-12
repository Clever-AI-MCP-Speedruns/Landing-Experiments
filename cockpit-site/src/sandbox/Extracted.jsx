import { useLang } from '../i18n/useLang.js'
import { fill, lineById, longDate } from './helpers.js'
import { useStamp } from './useStamp.js'

function Item({ label, line, deal, extra, onLine }) {
  const { t, L, lang } = useLang()
  const stamp = useStamp()
  return (
    <li className="px-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-[13px] font-medium text-mute">{label}</h4>
        {extra}
      </div>
      <blockquote className="mt-2 border-l-2 border-mark pl-3 text-[16px] leading-relaxed">
        “{fill(L(line.text), deal, lang)}”
      </blockquote>
      <button type="button" onClick={() => onLine(line.id)} className="mt-1.5 inline-flex min-h-11 items-center rounded-md pl-3 text-[13px] text-mute underline decoration-line underline-offset-4 hover:text-ink sm:min-h-9">
        {line.who} · {stamp(line)} · {t('sandbox.jump')}
      </button>
    </li>
  )
}

export default function Extracted({ deal, onLine }) {
  const { t, lang } = useLang()
  return (
    <section aria-labelledby="ex-h" className="rounded-xl border border-line bg-white">
      <h3 id="ex-h" className="border-b border-line px-4 py-3 text-[14px] font-semibold">{t('sandbox.extractedTitle')}</h3>
      <ul className="divide-y divide-line">
        <Item label={t('sandbox.pain')} line={lineById(deal, deal.pain)} deal={deal} onLine={onLine} />
        <Item
          label={t('sandbox.map')}
          line={lineById(deal, deal.map)}
          deal={deal}
          onLine={onLine}
          extra={deal.due != null ? <span className="tnum rounded-md bg-ink px-2 py-0.5 text-[13px] font-medium text-white">{t('sandbox.due', { date: longDate(lang, deal.due) })}</span> : null}
        />
      </ul>
    </section>
  )
}
