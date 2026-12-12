import { useLang } from '../i18n/useLang.js'
import { dealStatus } from './helpers.js'

const DOT = { pending: 'bg-warn', approved: 'bg-ok', rejected: 'bg-mute', blocked: 'bg-bad' }

export default function DealList({ deals, status, activeId, onSelect, vertical = false }) {
  const { t, fmtMoney, L } = useLang()
  const label = { pending: t('sandbox.statusPending'), approved: t('sandbox.statusApproved'), rejected: t('sandbox.statusRejected'), blocked: t('sandbox.statusBlocked') }
  return (
    <nav aria-label={t('sandbox.dealsLabel')} className={vertical ? 'min-w-0' : 'min-w-0 lg:col-span-2 xl:col-span-1'}>
      <h2 className="px-1 pb-2 text-[13px] font-medium text-mute">{t('sandbox.dealsLabel')} · {t('sandbox.showing')} · {t('sandbox.dealsCount', { n: deals.length })}</h2>
      <ul className={vertical ? 'grid gap-1.5' : '-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 max-xl:[mask-image:linear-gradient(90deg,#000_88%,transparent)] xl:mx-0 xl:flex-col xl:overflow-visible xl:px-0'}>
        {deals.map((d) => {
          const st = dealStatus(d, status)
          const on = d.id === activeId
          return (
            <li key={d.id} className={vertical ? '' : 'shrink-0 snap-start xl:shrink'}>
              <button
                type="button"
                onClick={() => onSelect(d.id)}
                aria-current={on ? 'true' : undefined}
                className={`grid gap-1 rounded-xl border p-3 text-left transition-colors ${vertical ? 'w-full' : 'w-[200px] xl:w-full'} ${on ? 'border-ink bg-white shadow-[inset_3px_0_0_#0b0d12]' : 'border-line bg-white hover:border-mute'}`}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-[15px] leading-snug font-semibold">{d.company}</span>
                </span>
                <span className="tnum text-[13px] text-mute">{fmtMoney(d.amount)} · {L(d.stage)}</span>
                <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[13px]">
                  <span className="text-mute">{t('sandbox.idle', { n: d.idle })}</span>
                  <span className="flex items-center gap-1.5 font-medium text-ink">
                    <span aria-hidden="true" className={`h-2 w-2 rounded-full ${DOT[st]}`} />
                    {label[st]}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
