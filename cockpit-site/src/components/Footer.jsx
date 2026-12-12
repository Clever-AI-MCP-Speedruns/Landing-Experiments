import { useLang } from '../i18n/useLang.js'
import { ROUTES, href } from '../hooks/useRoute.js'
import { Container } from './ui.jsx'
import { Logo } from './Header.jsx'
import { SECURITY_EMAIL } from '../config.js'

export default function Footer() {
  const { t } = useLang()
  return (
    <footer className="border-t border-line bg-white">
      <Container className="flex flex-col gap-6 py-10 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid gap-2">
          <Logo />
          <p className="text-[14px] text-mute">{t('footer.line')}</p>
        </div>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
          {ROUTES.map((r) => <li key={r}><a className="inline-flex min-h-11 items-center text-mute hover:text-ink" href={href(r)}>{t(`nav.${r}`)}</a></li>)}
          <li><a className="inline-flex min-h-11 items-center text-mute hover:text-ink" href={href('setup', 'security')}>{t('footer.security')}</a></li>
          <li><a className="inline-flex min-h-11 items-center text-mute hover:text-ink" href={href('setup', 'faq')}>{t('footer.faq')}</a></li>
          <li><a className="inline-flex min-h-11 items-center text-mute hover:text-ink" href={`mailto:${SECURITY_EMAIL}`}>{SECURITY_EMAIL}</a></li>
        </ul>
      </Container>
    </footer>
  )
}
