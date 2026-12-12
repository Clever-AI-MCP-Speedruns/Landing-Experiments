import { useEffect, useMemo, useState } from 'react'
import { LangCtx } from './context.js'
import en from './en.js'
import ru from './ru.js'

const DICTS = { en, ru }
const KEY = 'cai.lang'

function readLang() {
  try { return localStorage.getItem(KEY) === 'ru' ? 'ru' : 'en' } catch { return 'en' }
}
const lookup = (dict, key) => key.split('.').reduce((o, k) => (o == null ? o : o[k]), dict)
const locale = (lang) => (lang === 'ru' ? 'ru-RU' : 'en-US')

export function LangProvider({ children }) {
  const [lang, setLang] = useState(readLang)

  useEffect(() => {
    document.documentElement.lang = lang
    try { localStorage.setItem(KEY, lang) } catch { /* storage unavailable */ }
  }, [lang])

  const value = useMemo(() => {
    const t = (key, params) => {
      let v = lookup(DICTS[lang], key)
      if (v == null) v = lookup(DICTS.en, key)
      if (v == null) return key
      if (typeof v === 'string' && params) v = v.replace(/\{(\w+)\}/g, (_, k) => (params[k] ?? ''))
      return v
    }
    // Localized data helper: picks obj[lang], falling back to English.
    const L = (obj) => (obj && typeof obj === 'object' ? (obj[lang] ?? obj.en) : obj)
    const dateF = new Intl.DateTimeFormat(locale(lang), { month: 'short', day: 'numeric' })
    const moneyF = new Intl.NumberFormat(locale(lang), { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
    const timeF = new Intl.DateTimeFormat(locale(lang), { hour: '2-digit', minute: '2-digit' })
    return { lang, setLang, t, L, fmtDate: (d) => dateF.format(d), fmtMoney: (n) => moneyF.format(n), fmtTime: (d) => timeF.format(d) }
  }, [lang])

  return <LangCtx.Provider value={value}>{children}</LangCtx.Provider>
}

export default LangProvider
