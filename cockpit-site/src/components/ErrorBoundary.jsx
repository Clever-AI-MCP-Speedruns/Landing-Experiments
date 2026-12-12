import { Component } from 'react'
import { useLang } from '../i18n/useLang.js'
import { Btn, Container } from './ui.jsx'
import { SANDBOX_KEY } from '../sandbox/storage.js'

function Fallback({ onRetry, onReset }) {
  const { t } = useLang()
  return (
    <Container className="grid min-h-[50vh] content-center justify-items-start gap-3 py-16">
      <h1 className="text-[28px] font-semibold">{t('common.errTitle')}</h1>
      <p className="max-w-[56ch] text-[16px] text-mute">{t('common.errBody')}</p>
      <div className="flex flex-wrap gap-2">
        <Btn onClick={onRetry}>{t('common.errRetry')}</Btn>
        <Btn variant="ghost" onClick={onReset}>{t('common.errReset')}</Btn>
      </div>
    </Container>
  )
}

// Catches render errors and failed lazy chunk loads. Reload keeps saved sandbox state; Reset clears it.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { failed: false }
  }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error, info) {
    console.error('Page failed to render', error, info?.componentStack)
  }
  retry = () => window.location.reload()
  reset = () => {
    try { localStorage.removeItem(SANDBOX_KEY) } catch { /* ignore */ }
    window.location.reload()
  }
  render() {
    return this.state.failed ? <Fallback onRetry={this.retry} onReset={this.reset} /> : this.props.children
  }
}
