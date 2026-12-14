import { useEffect, useRef, useState } from 'react'
import { useLang } from '../i18n/useLang.js'
import { Arrow, Btn, Container, H2, Lede } from '../components/ui.jsx'
import { href } from '../hooks/useRoute.js'
import { DEALS, NAIVE_CALLS_PER_DEAL } from '../data/deals.js'
import { useSandbox } from '../sandbox/useSandbox.js'
import { dealStatus, writableFields } from '../sandbox/helpers.js'
import { DEFAULT_SETTINGS, buildTrace, composeDraft, evaluate } from '../sandbox/evaluate.js'
import DealList from '../sandbox/DealList.jsx'
import SourcePanel from '../sandbox/SourcePanel.jsx'
import Extracted from '../sandbox/Extracted.jsx'
import DraftPanel from '../sandbox/DraftPanel.jsx'
import PatchTable from '../sandbox/PatchTable.jsx'
import AuditLog from '../sandbox/AuditLog.jsx'
import Tabs from '../sandbox/Tabs.jsx'
import RunSetup from '../sandbox/RunSetup.jsx'
import TraceInspector from '../sandbox/TraceInspector.jsx'
import EvalPanel, { ScorePill } from '../sandbox/EvalPanel.jsx'
import RoundsPanel from '../sandbox/RoundsPanel.jsx'

// One cached query for the whole review against 4 reads per deal; every approved patch adds
// the same re-read and write on both sides (the landing's 41-vs-240 math uses the same model).
function ApiBar({ approved = 0 }) {
  const { t } = useLang()
  const BATCHED = 1 + 2 * approved
  const NAIVE = DEALS.length * NAIVE_CALLS_PER_DEAL + 2 * approved
  const pct = Math.max(4, Math.round((BATCHED / NAIVE) * 100))
  return (
    <section aria-labelledby="api-h" className="grid gap-2.5 rounded-xl border border-line bg-white p-4">
      <h3 id="api-h" className="text-[14px] font-semibold">{t('sandbox.apiTitle')}</h3>
      <div className="grid gap-1">
        <span className="tnum text-[14px] font-medium">{t('sandbox.apiBatched', { n: BATCHED })}</span>
        <span className="h-2 rounded-full bg-ok" style={{ width: `${pct}%` }} aria-hidden="true" />
      </div>
      <div className="grid gap-1">
        <span className="tnum text-[14px] text-mute">{t('sandbox.apiNaive', { n: NAIVE })}</span>
        <span className="h-2 w-full rounded-full bg-bad/70" aria-hidden="true" />
      </div>
      <span className="text-[13px] text-mute">{t('sandbox.apiNote')}</span>
    </section>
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

// Panel wrapper: visible on mobile when its tab is active; on desktop the right pane shows `right`.
function Panel({ id, tab, right, desktop = true, children, className = '' }) {
  const mobile = tab === id ? 'block' : 'hidden'
  const lg = !desktop ? 'lg:block' : right === id ? 'lg:block' : 'lg:hidden'
  return (
    <div id={`sbx-panel-${id}`} role="tabpanel" aria-labelledby={`sbx-${desktop ? 'd' : 'm'}-tab-${id}`} tabIndex={-1} className={`${mobile} ${lg} min-w-0 outline-none ${className}`}>
      {children}
    </div>
  )
}

export default function Sandbox() {
  const { t, L, lang } = useLang()
  const [state, act] = useSandbox()
  const [activeId, setActiveId] = useState(DEALS[0].id)
  const [activeLine, setActiveLine] = useState(null)
  const [editing, setEditing] = useState(false)
  const [moved, setMoved] = useState(0)
  const [tab, setTab] = useState('result')
  const [streamKey, setStreamKey] = useState(0)
  const [evalView, setEvalView] = useState('rounds')
  const heading = useRef(null)
  const workspace = useRef(null)
  // After a decision moves to the next deal, put focus on its heading so a second Enter can't approve it blind.
  useEffect(() => { if (moved) heading.current?.focus() }, [moved])

  const deal = DEALS.find((d) => d.id === activeId)
  const runs = state.runs[deal.id] || []
  const lastRun = runs[runs.length - 1]
  const applied = lastRun?.settings || DEFAULT_SETTINGS
  const [pending, setPending] = useState(applied)
  const st = dealStatus(deal, state.status)
  const decided = st === 'approved' || st === 'rejected'
  // Conflicting sources are never resolved for the rep: the newer one is only highlighted in the
  // patch table, and the field is written once the rep picks a source.
  const choices = { ...state.choices[deal.id] }
  const explicit = deal.patch.filter((p) => p.conflict).every((p) => state.choices[deal.id]?.[p.id] != null)
  const fields = writableFields(deal, choices)
  const done = DEALS.filter((d) => state.status[d.id]).length
  const edited = state.edits[deal.id]

  // Output of the current run, its trace and the judge's evaluation, all derived from state.
  const run = (() => {
    // keepEdit=false evaluates the generated draft even when the rep has a manual edit.
    const ctx = (settings, keepEdit = true) => {
      const composed = composeDraft(deal, lang, L, settings, t('ev.longExtra'))
      const own = keepEdit && edited != null
      const text = own ? edited : composed
      const trace = buildTrace(deal, { settings, text, status: state.status[deal.id], fields, L, lang })
      return { composed, text, trace, result: evaluate(deal, { text, settings, choices, explicit, edited: own, lang, L, trace }) }
    }
    return { ...ctx(applied), ctx }
  })()

  const [reviewing, setReviewing] = useState(false)
  // Started but undecided: unsaved text in the editor, a saved edit, or a picked source.
  const started = !decided && (edited != null || Object.keys(state.choices[deal.id] || {}).length > 0)
  const select = (id, force = false) => {
    if (!force && id !== activeId) {
      if (reviewing && !window.confirm(t('rounds.leaveConfirm'))) return
      if (!reviewing && editing && !window.confirm(t('sandbox.leaveEditing'))) return
      if (!reviewing && !editing && started && !window.confirm(t('sandbox.leaveStarted', { company: deal.company }))) return
    }
    setActiveId(id); setActiveLine(null); setEditing(false)
    const r = state.runs[id] || []
    setPending(r[r.length - 1]?.settings || DEFAULT_SETTINGS)
  }
  const advance = () => { const n = DEALS.find((d) => d.id !== deal.id && !state.status[d.id]); if (n) select(n.id, true); setMoved((x) => x + 1) }
  const startRun = (settings) => {
    const { result } = run.ctx(settings)
    setPending(settings)
    act('run', { id: deal.id, settings, overall: result.overall, scores: result.scores, verdict: result.verdict })
    setStreamKey((k) => k + 1)
    setTab('logs')
    workspace.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }
  const right = tab === 'setup' ? 'result' : tab

  // Multi-round review: where it starts, and how a round's draft goes back into the result.
  const RAW = { cite: false, ask: false, length: 'long' }
  const prepareReview = (start) => {
    const ctx = { deal, lang, L, choices, explicit, extra: t('ev.longExtra') }
    if (start === 'raw') return { ctx, settings: RAW, text: deal.draft ? composeDraft(deal, lang, L, RAW, ctx.extra) : null, edited: false }
    return { ctx, settings: applied, text: deal.draft ? run.text : null, edited: edited != null }
  }
  const applyReviewDraft = (round, engine) => {
    if (decided || !deal.draft) return false
    if (engine === 'rules' && !round.edited) {
      // Rule-based revisions are settings changes: apply them as a run and drop any manual edit.
      const { result } = run.ctx(round.settings, false)
      if (edited != null) act('edit', { id: deal.id, text: null })
      setPending(round.settings)
      act('run', { id: deal.id, settings: round.settings, overall: result.overall, scores: result.scores, verdict: result.verdict })
    } else {
      act('edit', { id: deal.id, text: round.text })
    }
    return true
  }

  const scoreBadge = <span className="hidden sm:inline"><ScorePill score={run.result.overall} /></span>
  const mobileTabs = [
    { id: 'setup', label: t('sandbox.tabSetup') },
    { id: 'result', label: t('sandbox.tabResult') },
    { id: 'logs', label: t('sandbox.tabLogs') },
    { id: 'eval', label: t('sandbox.tabEval'), badge: scoreBadge },
  ]

  return (
    <>
      <section className="border-b border-line bg-white">
        <Container className="py-10 lg:py-14">
          <H2 as="h1" className="lg:text-[44px]">{t('sandbox.title')}</H2>
          <Lede>{t('sandbox.sub')}</Lede>
        </Container>
      </section>

      <section className="bg-mist/60 py-6 lg:py-10">
        <Container wide>
          <div ref={workspace} className="scroll-mt-28 overflow-hidden rounded-2xl border border-ink/15 bg-white shadow-[0_30px_80px_-40px_rgba(11,13,18,.35)]">
            {/* Window bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5">
              <span className="flex items-center gap-2 text-[13px] font-medium">
                <span aria-hidden="true" className="h-2 w-2 rounded-full border-2 border-mute" />
                {t('common.window')}
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <span className="tnum text-[13px] text-mute" aria-live="polite">{t('sandbox.progress', { done, total: DEALS.length })}</span>
                <span className="rounded-md bg-mist px-2 py-0.5 text-[13px] font-medium">{t('sandbox.dataset')}</span>
              </span>
            </div>

            {/* Mobile: deal picker + tabs */}
            <div className="grid gap-3 border-b border-line bg-mist/70 px-3 py-3 lg:hidden">
              <label className="grid gap-1">
                <span className="text-[13px] font-medium text-mute">{t('sandbox.dealsLabel')}</span>
                <select value={activeId} onChange={(e) => select(e.target.value)} className="min-h-11 w-full rounded-lg border border-line bg-white px-3 text-[15px] font-medium">
                  {DEALS.map((d) => <option key={d.id} value={d.id}>{d.company} · {t(`sandbox.status${dealStatus(d, state.status)[0].toUpperCase()}${dealStatus(d, state.status).slice(1)}`)}</option>)}
                </select>
              </label>
              <Tabs tabs={mobileTabs} value={tab} onChange={setTab} idBase="sbx-m" label={t('sandbox.workspace')} className="rounded-xl bg-line/60 p-1" />
            </div>

            <div className="grid lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
              {/* Left: setup */}
              <Panel id="setup" tab={tab} right={right} desktop={false} className="border-line bg-mist/50 p-4 lg:border-r">
                  <RunSetup deal={deal} pending={pending} setPending={setPending} applied={applied} lastRun={lastRun} onRun={startRun}>
                    <div className="hidden lg:block">
                      <DealList deals={DEALS} status={state.status} activeId={activeId} onSelect={select} vertical />
                    </div>
                  </RunSetup>
              </Panel>

              {/* Right: result / logs / evaluation */}
              <div className="min-w-0">
                <div className="hidden items-center justify-between gap-3 border-b border-line bg-mist/70 px-4 py-2.5 lg:flex">
                  <Tabs tabs={mobileTabs.slice(1).map((x) => ({ ...x, badge: x.id === 'eval' ? <ScorePill score={run.result.overall} /> : null }))} value={right} onChange={setTab} idBase="sbx-d" label={t('sandbox.workspace')} className="rounded-xl bg-line/60 p-1" />
                  <span className="truncate text-[13px] text-mute">{deal.company}</span>
                </div>

                <Panel id="result" tab={tab} right={right} className="p-4">
                  <div className="grid gap-1 pb-4">
                    <h2 ref={heading} tabIndex={-1} className="text-[22px] leading-tight font-semibold tracking-tight outline-none">{deal.company}</h2>
                    <span className="text-[13px] text-mute">{t('sandbox.contact')}: {deal.contact.name} · {t('sandbox.owner')}: {deal.owner}</span>
                  </div>
                  <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
                    <div className="grid min-w-0 content-start gap-4">
                      <Extracted deal={deal} onLine={setActiveLine} />
                      <SourcePanel deal={deal} activeLine={activeLine} onLine={setActiveLine} />
                    </div>
                    <div className="grid min-w-0 content-start gap-4">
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
                          composed={run.composed}
                          edited={edited}
                          editing={editing}
                          setEditing={setEditing}
                          locked={decided}
                          onSave={(text) => act('edit', { id: deal.id, text })}
                          onLine={setActiveLine}
                        />
                      )}
                      {deal.patch.length > 0 && (
                        <PatchTable deal={deal} choices={choices} locked={decided} onLine={setActiveLine}
                          onChoose={(field, index, line) => act('choose', { id: deal.id, field, index, line, name: deal.patch.find((p) => p.id === field)?.field })} />
                      )}

                      <div role="group" aria-label={t('sandbox.decisionFor', { company: deal.company })} className="sticky bottom-2 z-20 grid min-h-[132px] content-start gap-2 rounded-xl border border-line bg-white p-3 shadow-[0_10px_30px_-12px_rgba(11,13,18,.35)] lg:bottom-4">
                        <p className="flex items-center justify-between gap-2 text-[13px] text-mute">
                          <span aria-hidden="true">{t('sandbox.decisionFor', { company: deal.company })}</span>
                          <button type="button" onClick={() => setTab('eval')} className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-1.5 hover:bg-mist">
                            {t('sandbox.tabEval')} <ScorePill score={run.result.overall} />
                          </button>
                        </p>
                        <p id="edit-hint" role="status" className="min-h-5 text-[13px] text-warn">{editing ? t('sandbox.editFirst') : ''}</p>
                        {decided ? (
                          <StatusBanner kind={st} action={<Btn variant="ghost" size="sm" onClick={() => { act('reopen', { id: deal.id }); setMoved((x) => x + 1) }}>{t('sandbox.undo')}</Btn>}>
                            {st === 'approved' ? t(deal.draft ? 'sandbox.approvedMsg' : 'sandbox.approvedPatchMsg', { n: fields.length }) : t('sandbox.rejectedMsg')}
                          </StatusBanner>
                        ) : (
                          <div className="grid gap-2 sm:flex sm:flex-wrap">
                            {deal.draft && (
                              <Btn disabled={editing} aria-describedby={editing ? 'edit-hint' : undefined} onClick={() => { act('approve', { id: deal.id, fields, patchOnly: false }); advance() }}>
                                {t('sandbox.approveN', { n: fields.length })}
                              </Btn>
                            )}
                            <Btn variant="ghost" disabled={editing} aria-describedby={editing ? 'edit-hint' : undefined} onClick={() => { act('reject', { id: deal.id }); advance() }}>{t('sandbox.reject')}</Btn>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </Panel>

                <Panel id="logs" tab={tab} right={right} className="grid gap-5 p-4">
                  <TraceInspector steps={run.trace} streamKey={streamKey} onSee={setTab} />
                  <ApiBar approved={Object.values(state.status).filter((s) => s === 'approved').length} />
                  {done === DEALS.length && (
                    <p className="flex flex-wrap items-center gap-3 text-[15px] font-medium">
                      {t('sandbox.allDone')}
                      <Btn as="a" href={href('setup', 'access')} size="sm" variant="mark">{t('sandbox.nextCta')} <Arrow /></Btn>
                    </p>
                  )}
                  <AuditLog audit={state.audit} onReset={() => { act('reset'); select(DEALS[0].id); setTab('result') }} />
                </Panel>

                <Panel id="eval" tab={tab} right={right} className="grid gap-4 p-4">
                  <div role="group" aria-label={t('sandbox.tabEval')} className="flex gap-1 rounded-xl bg-line/60 p-1 sm:w-fit">
                    {[['rounds', t('rounds.viewRounds'), state.reviews[deal.id] ? <ScorePill key="s" score={state.reviews[deal.id].rounds.at(-1).overall} /> : null], ['quick', t('rounds.viewQuick'), <ScorePill key="s" score={run.result.overall} />]].map(([id, label, badge]) => (
                      <button key={id} type="button" aria-pressed={evalView === id} onClick={() => setEvalView(id)}
                        className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-[14px] font-medium transition-colors sm:flex-none ${evalView === id ? 'bg-white text-ink shadow-[0_1px_2px_rgba(11,13,18,.12),0_0_0_1px_var(--color-line)]' : 'text-mute hover:bg-white/60 hover:text-ink'}`}>
                        {label}{badge && <span className="hidden sm:inline">{badge}</span>}
                      </button>
                    ))}
                  </div>
                  {/* Both stay mounted, so switching views never aborts a running review. */}
                  <div hidden={evalView !== 'rounds'}>
                    <RoundsPanel
                      key={deal.id}
                      deal={deal}
                      session={state.reviews[deal.id] || null}
                      prepare={prepareReview}
                      onSave={(id, session) => act('review', { id, session })}
                      onUse={applyReviewDraft}
                      onResolve={() => setTab('result')}
                      onViewResult={() => setTab('result')}
                      onBusy={setReviewing}
                      locked={decided}
                      hasEdit={edited != null}
                    />
                  </div>
                  <div hidden={evalView !== 'quick'}>
                    <p className="mb-3 text-[13px] text-mute">{t('rounds.quickNote')}</p>
                    <EvalPanel result={run.result} runs={runs} decided={decided} onApplyFix={startRun} />
                  </div>
                </Panel>
              </div>
            </div>
          </div>
          <p className="mt-3 text-[13px] text-mute">{t('common.synthetic')} {t('common.crmNote')}</p>
        </Container>
      </section>
    </>
  )
}
