import { useLang } from '../i18n/useLang.js'
import { ROUTES, href } from '../hooks/useRoute.js'
import { Btn, Container } from './ui.jsx'

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <svg aria-hidden="true" width="28" height="28" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#0b0d12" /><rect x="7" y="13" width="18" height="7" rx="1.5" fill="#ffd60a" /><rect x="7" y="8" width="12" height="2.5" rx="1.25" fill="#fff" /><rect x="7" y="22.5" width="15" height="2.5" rx="1.25" fill="#fff" /></svg>
      <span className="text-[17px] font-semibold tracking-tight max-[359px]:sr-only">Clever AI <span className="font-normal text-mute">MCP</span></span>
    </span>
  )
}

export function LangSwitch() {
  const { lang, setLang, t } = useLang()
  return (
    <div role="group" aria-label={t('nav.langLabel')} className="flex rounded-lg border border-line p-0.5">
      {['en', 'ru'].map((l) => (
        <button
          key={l}
          type="button"
          aria-pressed={lang === l}
          onClick={() => setLang(l)}
          className={`min-h-11 min-w-11 rounded-md px-2 text-[13px] font-semibold transition-colors ${lang === l ? 'bg-ink text-white' : 'text-mute hover:text-ink'}`}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  )
}

export default function Header({ page, onSkip }) {
  const { t } = useLang()
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80">
      <button type="button" onClick={onSkip} className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:rounded-md focus:bg-ink focus:px-3 focus:py-2 focus:text-white">{t('nav.skip')}</button>
      <Container className="flex h-16 items-center gap-2 sm:gap-4">
        <a href={href('overview')} className="inline-flex min-h-11 shrink-0 items-center" aria-label="Clever AI MCP"><Logo /></a>
        <nav aria-label={t('nav.menu')} className="ml-4 hidden md:block">
          <ul className="flex gap-1">
            {ROUTES.map((r) => (
              <li key={r}>
                <a
                  href={href(r)}
                  aria-current={page === r ? 'page' : undefined}
                  className={`inline-flex min-h-11 items-center rounded-md px-3 text-[15px] transition-colors ${page === r ? 'bg-mist font-medium text-ink' : 'text-mute hover:text-ink'}`}
                >
                  {t(`nav.${r}`)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <LangSwitch />
          <Btn as="a" href={href('overview', 'pilot')} size="sm"><span className="sm:hidden">{t('nav.ctaShort')}</span><span className="hidden sm:inline">{t('nav.cta')}</span></Btn>
        </div>
      </Container>
      {/* Mobile tabs */}
      <nav aria-label={t('nav.menu')} className="border-t border-line md:hidden">
        <ul className="grid grid-cols-3">
          {ROUTES.map((r) => (
            <li key={r}>
              <a
                href={href(r)}
                aria-current={page === r ? 'page' : undefined}
                className={`flex min-h-11 items-center justify-center px-1 text-center text-[13px] leading-tight ${page === r ? 'font-semibold text-ink shadow-[inset_0_-2px_0_#0b0d12]' : 'text-mute'}`}
              >
                {t(r === 'setup' ? 'nav.setupShort' : `nav.${r}`)}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  )
}
