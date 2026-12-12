import { useState } from 'react'
import { useLang } from '../i18n/useLang.js'
import { Btn } from '../components/ui.jsx'
import { fill } from './helpers.js'

// Body text with [n] markers rendered as buttons that jump to the cited source line.
function CitedBody({ text, cites, onLine }) {
  const { t } = useLang()
  const parts = text.split(/(\[\d\])/g)
  return parts.map((p, i) => {
    const m = p.match(/^\[(\d)\]$/)
    if (!m) {
      // leading punctuation belongs to the preceding badge (rendered with it, nowrap)
      const lead = i > 0 && /^\[\d\]$/.test(parts[i - 1]) ? (p.match(/^[.,;:!?)»”]+/) || [""])[0] : ""
      return <span key={i}>{p.slice(lead.length)}</span>
    }
    const id = cites[+m[1] - 1]
    const next = parts[i + 1] || ""
    const punct = (next.match(/^[.,;:!?)»”]+/) || [""])[0]
    return (
      <span key={i} className="whitespace-nowrap">
        <button type="button" onClick={() => onLine(id)} aria-label={t("sandbox.sourceN", { n: m[1] })}
          className="relative mx-0.5 inline-flex h-6 min-w-6 -translate-y-px after:absolute after:-inset-x-1 after:-inset-y-2.5 after:content-[''] items-center justify-center rounded bg-mark px-1 align-middle font-mono text-[13px] font-semibold text-ink hover:bg-ink hover:text-mark">
          {m[1]}
        </button>{punct}
      </span>
    )
  })
}

export default function DraftPanel({ deal, composed, edited, editing, setEditing, onSave, onLine, locked }) {
  const { t, L, lang } = useLang()
  const original = composed ?? fill(L(deal.draft.body), deal, lang)
  const [value, setValue] = useState('')

  const startEdit = () => { setValue(edited ?? original); setEditing(true) }
  const save = () => { onSave(value.trim() === original.trim() ? null : value); setEditing(false) }

  return (
    <section aria-labelledby="dr-h" className="rounded-xl border border-line bg-white">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2">
        <h3 id="dr-h" className="text-[14px] font-semibold">{t('sandbox.draftTitle')}</h3>
        {!editing && !locked && <Btn variant="ghost" size="sm" onClick={startEdit}>{t('sandbox.edit')}</Btn>}
      </header>
      <dl className="grid grid-cols-[72px_minmax(0,1fr)] gap-x-3 gap-y-1.5 border-b border-line px-4 py-3 text-[14px]">
        <dt className="text-mute">{t('sandbox.to')}</dt>
        <dd className="break-words">{deal.contact.name} &lt;{deal.contact.email}&gt;</dd>
        <dt className="text-mute">{t('sandbox.subject')}</dt>
        <dd className="font-medium">{fill(L(deal.draft.subject), deal, lang)}</dd>
      </dl>
      {editing ? (
        <div className="grid gap-3 p-4">
          <label htmlFor="draft-edit" className="sr-only">{t('sandbox.draftTitle')}</label>
          <textarea id="draft-edit" autoFocus value={value} onChange={(e) => setValue(e.target.value)} rows={12}
            className="w-full resize-y rounded-lg border border-line bg-white p-3 text-[16px] leading-relaxed focus:border-ink" />
          <div className="flex flex-wrap gap-2">
            <Btn size="sm" onClick={save}>{t('sandbox.save')}</Btn>
            <Btn size="sm" variant="ghost" onClick={() => setEditing(false)}>{t('sandbox.cancel')}</Btn>
          </div>
        </div>
      ) : (
        <div className="px-4 py-4">
          <p className="whitespace-pre-line text-[16px] leading-relaxed">
            {edited != null ? edited : <CitedBody text={original} cites={deal.draft.cites} onLine={onLine} />}
          </p>
          <p className="mt-3 text-[13px] text-mute">{edited != null ? t('sandbox.editedNote') : t('sandbox.citeHint')}</p>
        </div>
      )}
    </section>
  )
}
