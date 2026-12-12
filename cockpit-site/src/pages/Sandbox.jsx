import { useEffect, useRef, useState } from 'react'
import { useLang } from '../i18n/useLang.js'
import { Arrow, Btn, Container, H2, Lede } from '../components/ui.jsx'
import { href } from '../hooks/useRoute.js'
import { DEALS, NAIVE_CALLS_PER_DEAL, TOOL_TRACE } from '../data/deals.js'
import { useSandbox } from '../sandbox/useSandbox.js'
import { dealStatus, writableFields } from '../sandbox/helpers.js'
import DealList from '../sandbox/DealList.jsx'
import SourcePanel from '../sandbox/SourcePanel.jsx'
import Extracted from '../sandbox/Extracted.jsx'
import DraftPanel from '../sandbox/DraftPanel.jsx'
import PatchTable from '../sandbox/PatchTable.jsx'
import AuditLog from '../sandbox/AuditLog.jsx'

const BATCHED = 1
const NAIVE = DEALS.length * NAIVE_CALLS_PER_DEAL

function SessionBar() {
  const { t } = useLang()
  const pct = Math.max(4, Math.round((BATCHED / NAIVE) * 100))
  return (
    <div className="grid gap-4 border-b border-line bg-mist px-4 py-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-8">
      <div className="grid content-start gap-2">
        <span className="text-[13px] text-mute">{t('sandbox.promptLabel')}</span>
        <p className="rounded-lg border border-line bg-white px-3 py-2.5 text-[15px]">{t('sandbox.prompt')}</p>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[13px] text-mute">{t('sandbox.tools')}</span>
          {TOOL_TRACE.map((x) => <code key={x} className="rounded-md border border-line bg-white px-1.5 py-0.5 text-[13px]">{x}</code>)}
        </div>
      </div>
      <div className="grid content-start gap-2">
        <span className="text-[13px] text-mute">{t('sandbox.apiTitle')}</span>
        <div className="grid gap-2.5 rounded-lg border border-line bg-white p-3">
          <div className="grid gap-1">
            <span className="tnum text-[14px] font-medium">{t('sandbox.apiBatched', { n: BATCHED })}</span>
            <span className="h-2 rounded-full bg-ok" style={{ width: `${pct}%` }} aria-hidden="true" />
          </div>
          <div className="grid gap-1">
            <span className="tnum text-[14px] text-mute">{t('sandbox.apiNaive', { n: NAIVE })}</span>
            <span className="h-2 w-full rounded-full bg-bad/70" aria-hidden="true" />
          </div>
          <span className="text-[13px] text-mute">{t('sandbox.apiNote')}</span>
        </div>
      </div>
    </div>
  )
}

function StatusBanner({ kind, children, action }) {
  const tone = { approved: 'border-ok/30 bg-ok-soft text-ok', rejected: 'border-line bg-mist text-ink', blocked: 'border-bad/30 bg-bad-soft text-bad' }[kind]
  return (
    <div role="status" className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-[14px] ${tone}`}>
      <div className="min-w-0">{children}</div>
      {action}
    </div>
  )
}

export default function Sandbox() {
  const { t } = useLang()
  const [state, act] = useSandbox()
  const [activeId, setActiveId] = useState(DEALS[0].id)
  const [activeLine, setActiveLine] = useState(null)
  const [editing, setEditing] = useState(false)
  const [moved, setMoved] = useState(0)
  const heading = useRef(null)
  // After a decision moves to the next deal, put focus on its heading so a second Enter can't approve it blind.
  useEffect(() => { if (moved) heading.current?.focus() }, [moved])

  const deal = DEALS.find((d) => d.id === activeId)
  const st = dealStatus(deal, state.status)
  const decided = st === 'approved' || st === 'rejected'
  const choices = { ...Object.fromEntries(deal.patch.filter((p) => p.preferred != null).map((p) => [p.id, p.preferred])), ...state.choices[deal.id] }
  const fields = writableFields(deal, choices)
  const done = DEALS.filter((d) => state.status[d.id]).length

  const select = (id) => { setActiveId(id); setActiveLine(null); setEditing(false) }
  const advance = () => { const n = DEALS.find((d) => d.id !== deal.id && !state.status[d.id]); if (n) select(n.id); setMoved((x) => x + 1) }

  return (
    <>
      <section className="border-b border-line bg-white">
        <Container className="py-10 lg:py-14">
          <H2 as="h1" className="lg:text-[44px]">{t('sandbox.title')}</H2>
          <Lede>{t('sandbox.sub')}</Lede>
        </Container>
      </section>

      <section className="bg-mist/60 py-8 lg:py-10">
        <Container wide>
          <div className="rounded-2xl border border-ink/15 bg-white shadow-[0_30px_80px_-40px_rgba(11,13,18,.35)]">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-line bg-white px-4 py-2.5">
              <span className="flex items-center gap-2 text-[13px] font-medium">
                <span aria-hidden="true" className="h-2 w-2 rounded-full border-2 border-mute" />
                {t('common.window')}
              </span>
              <span className="rounded-md bg-mist px-2 py-0.5 text-[13px] font-medium">{t('sandbox.dataset')}</span>
            </div>
            <SessionBar />

            <div className="grid gap-5 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] xl:grid-cols-[220px_minmax(0,1fr)_minmax(0,1.1fr)]">
              <DealList deals={DEALS} status={state.status} activeId={activeId} onSelect={select} />

              <div className="grid content-start gap-4">
                <div className="grid gap-1">
                  <h2 ref={heading} tabIndex={-1} className="text-[22px] leading-tight font-semibold tracking-tight outline-none">{deal.company}</h2>
                  <span className="text-[13px] text-mute">{t('sandbox.contact')}: {deal.contact.name} · {t('sandbox.owner')}: {deal.owner}</span>
                </div>
                <Extracted deal={deal} onLine={setActiveLine} />
                <SourcePanel deal={deal} activeLine={activeLine} onLine={setActiveLine} />
              </div>

              <div className="grid content-start gap-4">
                {deal.dnc && (
                  <StatusBanner kind="blocked">
                    <strong className="block font-semibold">{t('sandbox.blockedTitle')}</strong>
                    <span className="text-ink/80">{t('sandbox.blockedBody')}</span>
                  </StatusBanner>
                )}
                {deal.draft && (
                  <DraftPanel
                    key={deal.id}
                    deal={deal}
                    edited={state.edits[deal.id]}
                    editing={editing}
                    setEditing={setEditing}
                    locked={decided}
                    onSave={(text) => act('edit', { id: deal.id, text })}
                    onLine={setActiveLine}
                  />
                )}
                <PatchTable deal={deal} choices={choices} locked={decided} onLine={setActiveLine}
                  onChoose={(field, index, line) => act('choose', { id: deal.id, field, index, line, name: deal.patch.find((p) => p.id === field)?.field })} />

                <div role="group" aria-label={t('sandbox.decisionFor', { company: deal.company })} className="sticky bottom-2 z-20 grid min-h-[132px] content-start gap-2 rounded-xl border border-line bg-white p-3 shadow-[0_10px_30px_-12px_rgba(11,13,18,.35)] lg:bottom-4">
                  <p aria-hidden="true" className="text-[13px] text-mute">{t('sandbox.decisionFor', { company: deal.company })}</p>
                  <p id="edit-hint" role="status" className="min-h-5 text-[13px] text-warn">{editing ? t('sandbox.editFirst') : ''}</p>
                  {decided ? (
                    <StatusBanner kind={st} action={<Btn variant="ghost" size="sm" onClick={() => { act('reopen', { id: deal.id }); setMoved((x) => x + 1) }}>{t('sandbox.undo')}</Btn>}>
                      {st === 'approved' ? t(deal.draft ? 'sandbox.approvedMsg' : 'sandbox.approvedPatchMsg', { n: fields.length }) : t('sandbox.rejectedMsg')}
                    </StatusBanner>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Btn disabled={editing} aria-describedby={editing ? 'edit-hint' : undefined} onClick={() => { act('approve', { id: deal.id, fields, patchOnly: !deal.draft }); advance() }}>
                        {deal.draft ? t('sandbox.approveN', { n: fields.length }) : t('sandbox.approvePatchOnly', { n: fields.length })}
                      </Btn>
                      <Btn variant="ghost" disabled={editing} aria-describedby={editing ? 'edit-hint' : undefined} onClick={() => { act('reject', { id: deal.id }); advance() }}>{t('sandbox.reject')}</Btn>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="grid gap-3 border-t border-line p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="tnum text-[14px] text-mute" aria-live="polite">{t('sandbox.progress', { done, total: DEALS.length })}</p>
                {done === DEALS.length && (
                  <p className="flex flex-wrap items-center gap-3 text-[15px] font-medium">
                    {t('sandbox.allDone')}
                    <Btn as="a" href={href('setup', 'access')} size="sm" variant="mark">{t('sandbox.nextCta')} <Arrow /></Btn>
                  </p>
                )}
              </div>
              <AuditLog audit={state.audit} onReset={() => { act('reset'); select(DEALS[0].id) }} />
            </div>
          </div>
          <p className="mt-3 text-[13px] text-mute">{t('common.synthetic')} {t('common.crmNote')}</p>
        </Container>
      </section>
    </>
  )
}
