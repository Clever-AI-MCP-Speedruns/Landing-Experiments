import { useRef } from 'react'

// Accessible tab list (arrow keys, Home/End). Panels are rendered by the parent with
// id={`${idBase}-panel-${tab.id}`} and aria-labelledby={`${idBase}-tab-${tab.id}`}.
export default function Tabs({ tabs, value, onChange, idBase, label, className = '' }) {
  const refs = useRef({})
  const move = (e, i) => {
    const last = tabs.length - 1
    const next = { ArrowRight: i === last ? 0 : i + 1, ArrowLeft: i === 0 ? last : i - 1, Home: 0, End: last }[e.key]
    if (next == null) return
    e.preventDefault()
    onChange(tabs[next].id)
    refs.current[tabs[next].id]?.focus()
  }
  return (
    <div role="tablist" aria-label={label} className={`flex gap-1 ${className}`}>
      {tabs.map((tab, i) => {
        const on = tab.id === value
        return (
          <button
            key={tab.id}
            ref={(el) => { refs.current[tab.id] = el }}
            type="button"
            role="tab"
            id={`${idBase}-tab-${tab.id}`}
            aria-selected={on}
            aria-controls={`sbx-panel-${tab.id}`}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => move(e, i)}
            className={`relative inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-[13px] font-medium transition-colors sm:flex-none sm:px-3.5 sm:text-[14px] ${on ? 'bg-white text-ink shadow-[0_1px_2px_rgba(11,13,18,.12),0_0_0_1px_var(--color-line)]' : 'text-mute hover:bg-white/60 hover:text-ink'}`}
          >
            {tab.label}
            {tab.badge}
          </button>
        )
      })}
    </div>
  )
}
