import { useEffect, useRef } from 'react'
import { useLang } from '../i18n/useLang.js'
import { addDays } from '../data/deals.js'
import { fill } from './helpers.js'
import { useStamp } from './useStamp.js'

export default function SourcePanel({ deal, activeLine, onLine }) {
  const { t, L, lang, fmtDate } = useLang()
  const stamp = useStamp()
  const refs = useRef({})
  const marked = new Set([deal.pain, deal.map, ...(deal.draft?.cites || [])])

  useEffect(() => {
    const el = activeLine && refs.current[activeLine]
    if (el) el.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [activeLine])

  return (
    <section aria-labelledby="src-h" className="rounded-xl border border-line bg-white">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3">
        <h3 id="src-h" className="text-[14px] font-semibold">{deal.source.type === 'call' ? t('sandbox.sourceCall') : t('sandbox.sourceEmail')}</h3>
        <span className="text-[13px] text-mute">{L(deal.source.label)} · {fmtDate(addDays(-deal.source.daysAgo))}</span>
      </header>
      <ol className="max-h-[320px] overflow-y-auto p-2">
        {deal.lines.map((ln) => {
          const isMark = marked.has(ln.id)
          const on = activeLine === ln.id
          return (
            <li key={ln.id} ref={(el) => { refs.current[ln.id] = el }}>
              <button
                type="button"
                onClick={() => onLine(ln.id)}
                aria-pressed={on}
                className={`grid min-h-11 w-full grid-cols-[52px_minmax(0,1fr)] gap-3 rounded-lg px-2 py-2.5 text-left transition-colors ${on ? 'bg-mark-soft ring-1 ring-mark' : 'hover:bg-mist'}`}
              >
                <span className="tnum pt-0.5 font-mono text-[13px] text-mute">{stamp(ln)}</span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium text-mute">{ln.who}{ln.kind === 'email' ? ` · ${t('sandbox.emailTag')}` : ''}</span>
                  <span className={`text-[15px] leading-relaxed ${isMark ? 'cite' : ''}`}>{fill(L(ln.text), deal, lang)}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
