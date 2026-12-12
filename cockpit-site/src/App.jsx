import { lazy, Suspense, useEffect, useRef } from 'react'
import Header from './components/Header.jsx'
import Footer from './components/Footer.jsx'
import Overview from './pages/Overview.jsx'
import { useRoute } from './hooks/useRoute.js'
import { useLang } from './i18n/useLang.js'
import ErrorBoundary from './components/ErrorBoundary.jsx'

const Sandbox = lazy(() => import('./pages/Sandbox.jsx'))
const Setup = lazy(() => import('./pages/Setup.jsx'))
const Admin = lazy(() => import('./pages/Admin.jsx'))
const PAGES = { overview: Overview, sandbox: Sandbox, setup: Setup, admin: Admin }

export default function App() {
  const { page, anchor, n } = useRoute()
  const { t } = useLang()
  const main = useRef(null)
  const first = useRef(true)

  useEffect(() => { document.title = t(`meta.${page}`) }, [page, t])

  useEffect(() => {
    const isFirst = first.current
    first.current = false
    if (anchor) {
      // Wait for lazy pages to render, then scroll.
      let tries = 0
      const go = () => {
        const el = document.getElementById(anchor)
        if (el) el.scrollIntoView({ block: 'start' })
        else if (tries++ < 20) setTimeout(go, 50)
      }
      requestAnimationFrame(go)
      return
    }
    if (!isFirst) {
      window.scrollTo(0, 0)
      main.current?.focus({ preventScroll: true })
    }
  }, [page, anchor, n])

  const Page = PAGES[page]
  return (
    <>
      <Header page={page} onSkip={() => main.current?.focus()} />
      <main id="main" ref={main} tabIndex={-1} className="outline-none">
        <ErrorBoundary key={page}>
          <Suspense fallback={<div className="min-h-[70vh]" aria-busy="true" />}>
            <Page />
          </Suspense>
        </ErrorBoundary>
      </main>
      <Footer />
    </>
  )
}
