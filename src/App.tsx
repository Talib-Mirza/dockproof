import React, { useState } from 'react'
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BarChart3, Check, ChevronRight,
  CircleAlert, Clock3, Download, FileCheck2, FileText, FlaskConical, GitCompareArrows,
  LayoutGrid, ListFilter, Pencil, RotateCcw, Search, Warehouse,
} from 'lucide-react'
import { benchmarkLoads, featuredLoads } from './data'
import { auditLoad, draftAudit, money, runBenchmark, simulateDock, sources } from './model'
import type { Audit, Citation, Documents, Load, Source, Status } from './model'

const stateName: Record<Status, string> = { approve: 'Approve', dispute: 'Dispute', hold: 'Hold' }
const tabs = ['Breakdown', 'Evidence', 'Draft'] as const
type DetailTab = typeof tabs[number]
type Page = 'workbench' | 'simulation' | 'benchmark'
type Filter = 'all' | Status
const benchmark = runBenchmark(benchmarkLoads)

function StatusPill({ status }: { status: Status }) {
  return <span className={`pill pill-${status}`}><i />{stateName[status]}</span>
}

export default function App() {
  const [page, setPage] = useState<Page>('workbench')
  const [selected, setSelected] = useState(featuredLoads[0].id)
  const [edits, setEdits] = useState<Record<string, Documents>>({})
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [minutes, setMinutes] = useState(30)
  const records = featuredLoads.map(load => ({ load, audit: auditLoad(load, edits[load.id]) }))
  const visible = records.filter(({ load, audit }) =>
    (filter === 'all' || filter === audit.status) &&
    `${load.id} ${load.carrier} ${load.facility}`.toLowerCase().includes(search.trim().toLowerCase()),
  )
  const selectedRecord = visible.find(({ load }) => load.id === selected) ?? visible[0]
  const billed = records.reduce((sum, { audit }) => sum + (audit.billed?.value ?? 0), 0)
  const disputes = records.filter(({ audit }) => audit.status === 'dispute')
  const overbilling = disputes.reduce((sum, { audit }) => sum + (audit.delta ?? 0), 0)
  const simulation = records.flatMap(record => {
    const outcome = simulateDock(record.audit, minutes)
    return outcome ? [{ ...record, outcome }] : []
  })
  const simulationSavings = simulation.reduce((sum, { outcome }) => sum + outcome.savingsCents, 0)
  const beforeCents = simulation.reduce((sum, { audit }) => sum + (audit.rated?.cents ?? 0), 0)
  const counts: Record<Filter, number> = {
    all: records.length,
    approve: records.filter(({ audit }) => audit.status === 'approve').length,
    dispute: disputes.length,
    hold: records.filter(({ audit }) => audit.status === 'hold').length,
  }
  function navigate(next: Page) {
    setPage(next)
    window.scrollTo(0, 0)
  }
  function updateDocument(id: string, source: Source, content: string) {
    const original = featuredLoads.find(load => load.id === id)
    if (!original) return
    const next = { ...(edits[id] ?? original.documents), [source]: content }
    if (filter !== 'all' && auditLoad(original, next).status !== filter) setFilter('all')
    setSelected(id)
    setEdits(current => ({ ...current, [id]: next }))
  }
  function selectLoad(id: string) {
    setSelected(id)
    requestAnimationFrame(() => {
      const panel = document.querySelector('.detail')
      const queue = document.querySelector('.queue')
      if (panel && queue && panel.getBoundingClientRect().top >= queue.getBoundingClientRect().bottom) {
        panel.scrollIntoView({ block: 'start' })
      }
    })
  }
  const navItems = [
    { key: 'workbench', label: 'Audit workbench', Icon: LayoutGrid },
    { key: 'simulation', label: 'Dock simulator', Icon: GitCompareArrows },
    { key: 'benchmark', label: 'Benchmark', Icon: BarChart3 },
  ] as const
  const pageName = navItems.find(item => item.key === page)?.label
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => navigate('workbench')} aria-label="DockProof home">
          <span className="brand-mark"><Warehouse size={21} strokeWidth={2.25} /></span>
          <span>Dock<span>Proof</span><small>Freight operations</small></span>
        </button>
        <div className="nav-group">
          <div className="nav-caption">Workspace</div>
          <nav aria-label="Workspace">
            {navItems.map(({ key, label, Icon }) => (
              <button key={key} onClick={() => navigate(key)} className={page === key ? 'nav-active' : ''} aria-current={page === key ? 'page' : undefined}>
                <Icon size={18} strokeWidth={1.8} />{label}
              </button>
            ))}
          </nav>
        </div>
        <div className="side-footer">
          <div className="side-foot-icon"><FlaskConical size={16} /></div>
          <div>Demo workspace<small>Synthetic records only</small></div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumbs"><Warehouse size={15} /> Operations <ChevronRight size={14} /> <strong>{pageName}</strong></div>
          <span className="workspace-indicator"><i /> Synthetic data</span>
        </header>
        <main className="main">
          {page === 'workbench' && <>
            <div className="page-heading">
              <div>
                <div className="eyebrow">Freight audit</div>
                <h1>Detention audit</h1>
                <p>Verify carrier charges against contract terms and dock evidence.</p>
              </div>
              <button className="button button-secondary" onClick={() => navigate('benchmark')}><BarChart3 size={16} /> View benchmark <ArrowUpRight size={14} /></button>
            </div>
            <section className="stats" aria-label="Audit overview">
              <Stat icon={<FileText />} label="Invoiced charges" value={money(billed)} sub={`${records.length} loads in the workbench`} />
              <Stat icon={<CircleAlert />} label="Billing discrepancies" value={money(overbilling)} sub={`${disputes.length} invoices to dispute`} variant="amber" />
              <Stat icon={<Clock3 />} label="Estimated savings" value={money(simulationSavings)} sub={`With ${minutes} min faster turnaround`} variant="green" action={() => navigate('simulation')} />
            </section>
            <div className="desk">
              <section className="panel queue" aria-labelledby="queue-title">
                <div className="queue-heading">
                  <div><div className="section-kicker">Invoice review</div><h2 id="queue-title">Audit queue</h2></div>
                  <label className="search"><Search size={16} /><input type="search" placeholder="Search" aria-label="Search loads" value={search} onChange={event => setSearch(event.target.value)} /></label>
                </div>
                <div className="filters" aria-label="Filter by audit decision">
                  <ListFilter size={15} className="filter-icon" />
                  {(['all', 'dispute', 'hold', 'approve'] as const).map(key =>
                    <button key={key} className={filter === key ? 'filter-active' : ''} aria-pressed={filter === key} onClick={() => setFilter(key)}>
                      {key === 'all' ? 'All' : stateName[key]} <span>{counts[key]}</span>
                    </button>,
                  )}
                </div>
                <div className="queue-columns" aria-hidden="true"><span>Load / carrier</span><span>Billed</span><span>Decision</span></div>
                <div className="queue-rows">
                  {visible.map(({ load, audit }) => (
                    <button key={load.id} className={`load-row ${load.id === selectedRecord?.load.id ? 'row-selected' : ''}`} onClick={() => selectLoad(load.id)} aria-pressed={load.id === selectedRecord?.load.id}>
                      <span className="row-load"><strong>{load.id}</strong><small>{load.carrier}</small></span>
                      <span className="row-billed">{audit.billed ? money(audit.billed.value) : '—'}</span>
                      <span className="row-decision"><StatusPill status={audit.status} /><ChevronRight size={15} /></span>
                    </button>
                  ))}
                  {!visible.length && <div className="empty">No loads match those filters.</div>}
                </div>
                <div className="queue-footer"><span>{visible.length} of {records.length} loads</span><span>Synthetic carrier invoices</span></div>
              </section>
              {selectedRecord
                ? <Detail key={selectedRecord.load.id} {...selectedRecord}
                    documents={edits[selectedRecord.load.id] ?? selectedRecord.load.documents}
                    updateDocument={(source, value) => updateDocument(selectedRecord.load.id, source, value)}
                  />
                : <section className="panel no-detail"><FileCheck2 size={26} /><h2>Choose a load to review</h2><p>Adjust your search or filter to see matching loads.</p></section>}
            </div>
          </>}
          {page === 'simulation' && <>
            <div className="page-heading">
              <div><div className="eyebrow">Dock operations</div><h1>Dock simulator</h1><p>Estimate how faster dock turnaround changes contract-rated charges.</p></div>
              <button className="button button-secondary" onClick={() => navigate('workbench')}><LayoutGrid size={16} /> Back to workbench</button>
            </div>
            <div className="simulation-layout">
              <section className="panel slider-panel">
                <div className="section-kicker">Turnaround scenario</div><h2>Minutes saved per load</h2>
                <div className="slider-value"><Clock3 size={25} /> <strong>{minutes}</strong> min</div>
                <label className="range-label"><span className="visually-hidden">Minutes saved per load</span><input type="range" min="0" max="180" step="5" value={minutes} onChange={event => setMinutes(Number(event.target.value))} /></label>
                <div className="range-scale"><span>0 min</span><span>90 min</span><span>180 min</span></div>
                <div className="presets">{[15, 30, 60, 120].map(value => <button key={value} aria-pressed={value === minutes} onClick={() => setMinutes(value)}>{value} min</button>)}</div>
              </section>
              <section className="panel result-panel">
                <div className="stat-icon green"><ArrowDownRight /></div>
                <div className="section-kicker">Estimated savings</div>
                <div className="simulation-total">{money(simulationSavings)}</div>
                <p>Contract-rated detention drops from <strong>{money(beforeCents)}</strong> to <strong>{money(beforeCents - simulationSavings)}</strong> across {simulation.length} eligible loads.</p>
                <p className="faint">{counts.hold} held {counts.hold === 1 ? 'load excluded' : 'loads excluded'}. Each estimate uses the contract's free time, increments and cap.</p>
              </section>
            </div>
            <section className="panel data-panel">
              <div className="queue-heading"><div><div className="section-kicker">Contract rerating</div><h2>Savings by load</h2></div></div>
              <div className="table-scroll"><table>
                <thead><tr><th>Load</th><th>Carrier</th><th>Current charge</th><th>Simulated charge</th><th>Savings</th></tr></thead>
                <tbody>{simulation.map(({ load, audit, outcome }) => <tr key={load.id}><th scope="row">{load.id}</th><td>{load.carrier}</td><td>{money(audit.rated?.cents ?? 0)}</td><td>{money(outcome.cents)}</td><td className={outcome.savingsCents ? 'positive' : undefined}>{money(outcome.savingsCents)}</td></tr>)}</tbody>
              </table></div>
              {!simulation.length && <div className="empty">No loads have a verified rate calculation.</div>}
            </section>
          </>}
          {page === 'benchmark' && <Benchmark onBack={() => navigate('workbench')} />}
          <footer className="workspace-footer"><span>DockProof</span><span>Evidence-first detention auditing</span></footer>
        </main>
      </div>
    </div>
  )
}

function Stat({ icon, label, value, sub, variant = '', action }: { icon: React.ReactNode; label: string; value: string; sub: string; variant?: string; action?: () => void }) {
  const content = <><span className={`stat-icon ${variant}`}>{icon}</span><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-sub">{sub}</div>{action && <ArrowUpRight className="stat-arrow" size={18} />}</>
  return action ? <button className="stat stat-link" onClick={action}>{content}</button> : <div className="stat">{content}</div>
}

function Detail({ load, audit, documents, updateDocument }: { load: Load; audit: Audit; documents: Documents; updateDocument: (source: Source, value: string) => void }) {
  const [tab, setTab] = useState<DetailTab>('Breakdown')
  const [source, setSource] = useState<Source>('Invoice')
  const [highlight, setHighlight] = useState<number>()
  const [edit, setEdit] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [showRawDraft, setShowRawDraft] = useState(false)
  function selectSource(next: Source, line?: number) {
    setSource(next)
    setHighlight(line)
    setNotice('')
  }
  function openCitation(citation: Citation) {
    selectSource(citation.source, citation.line)
    setTab('Evidence')
  }
  function saveEvidence() {
    if (edit === null) return
    updateDocument(source, edit)
    setEdit(null)
    setNotice('Evidence saved and invoice rerated.')
  }
  function downloadDraft() {
    const blob = new Blob([draftAudit(load, audit)], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${load.id}-${audit.status === 'dispute' ? 'dispute' : 'evidence-request'}.txt`
    anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const draftTitle = audit.status === 'dispute' ? 'Dispute draft' : 'Evidence request'
  function timeLabel(citation: Citation) {
    const time = /T(\d{2}:\d{2})/.exec(citation.text)?.[1]
    return time ?? '—'
  }
  return <section className="panel detail" aria-label={`Audit for ${load.id}`}>
    <div className="detail-heading">
      <div><div className="section-kicker">Load review</div><h2>{load.id}</h2><p>{load.carrier}<span>·</span>{load.facility}</p></div>
      <StatusPill status={audit.status} />
    </div>
    <div className="detail-tabs" aria-label="Load review sections">
      {tabs.filter(item => item !== 'Draft' || audit.status !== 'approve').map(item => (
        <button key={item} className={item === tab || (item === 'Breakdown' && tab === 'Draft' && audit.status === 'approve') ? 'tab-active' : ''} aria-pressed={item === tab} disabled={edit !== null && item !== tab} onClick={() => setTab(item)}>
          {item === 'Breakdown' ? <Activity size={15} /> : item === 'Evidence' ? <FileText size={15} /> : <FileCheck2 size={15} />}
          {item}
        </button>
      ))}
    </div>
    {(tab === 'Breakdown' || (tab === 'Draft' && audit.status === 'approve')) && <>
      <div className="detail-body">
        <div className="amounts">
          <div><span>Billed</span><strong>{audit.billed ? money(audit.billed.value) : '—'}</strong></div>
          <div><span>Contract allows</span><strong>{audit.rated ? money(audit.rated.cents) : '—'}</strong></div>
          <div className={audit.status === 'dispute' ? 'dispute-amount' : ''}><span>Variance</span><strong>{audit.delta === null ? '—' : money(audit.delta)}</strong></div>
        </div>
        {audit.issues.length > 0 ? <div className="review-issues" aria-label="Review issues">
          {audit.issues.map((issue, index) => <div className="issue" key={index}><CircleAlert size={16} /><div>{issue.message}{issue.citations.length > 0 && <div className="issue-sources">{issue.citations.map(cite => <CitationLink key={`${cite.source}-${cite.line}`} citation={cite} openCitation={openCitation} />)}</div>}</div></div>)}
        </div> : audit.rated && audit.terms && <>
          <h3 className="detail-label">Detention calculation</h3>
          <VisitTimeline audit={audit} />
          <div className="calculation">
            <CalcRow title="Clock start" value={audit.clockStart ? timeLabel(audit.clockStart.citation) : '—'} citation={audit.clockStart?.citation} openCitation={openCitation} />
            <CalcRow title="Gate check-out" value={audit.checkOut ? timeLabel(audit.checkOut.citation) : '—'} citation={audit.checkOut?.citation} openCitation={openCitation} />
            <CalcRow title="Contract free time" value={`${audit.terms.freeMinutes} min`} citation={audit.evidence.find(cite => /^\s*Free minutes\s*:/i.test(cite.text))} openCitation={openCitation} />
            <CalcRow title="Billable time" value={`${audit.rated.chargeableMinutes} min`} />
            <CalcRow title={`Rounded to ${audit.rated.increments} × ${audit.terms.incrementMinutes} min`} value={money(audit.rated.beforeCapCents)} citation={audit.evidence.find(cite => /^\s*Rate per increment\s*:/i.test(cite.text))} openCitation={openCitation} />
            {audit.rated.beforeCapCents > audit.rated.cents && <CalcRow title="Contract cap" value={money(audit.rated.cents)} citation={audit.evidence.find(cite => /^\s*Maximum charge\s*:/i.test(cite.text))} openCitation={openCitation} />}
          </div>
        </>}
        {audit.fee && audit.feeMatch && <div className="fee-note"><FlaskConical size={15} /><span>Fee match <strong>{audit.feeMatch.label}</strong> <span className="fee-divider">·</span> {Math.round(audit.feeMatch.score * 100)}% similarity</span><CitationLink citation={audit.fee.citation} openCitation={openCitation} /></div>}
      </div>
      <div className="detail-footer">
        {audit.status === 'approve'
          ? <span className="verified"><Check size={17} /> Invoice matches contract</span>
          : <button className="button button-primary" onClick={() => setTab('Draft')}><FileCheck2 size={17} /> Open {draftTitle.toLowerCase()} <ArrowRight size={15} /></button>}
      </div>
    </>}
    {tab === 'Evidence' && <div className="detail-body evidence-body">
      <div className="source-toolbar">
        <label className="source-select"><span className="visually-hidden">Evidence document</span><select disabled={edit !== null} value={source} onChange={event => selectSource(event.target.value as Source)}>{sources.map(item => <option key={item}>{item}</option>)}</select></label>
        <button className="button button-small button-secondary" disabled={edit !== null} onClick={() => { setEdit(documents[source]); setNotice('') }}><Pencil size={14} /> Edit text</button>
      </div>
      {edit !== null
        ? <><textarea className="document-input" value={edit} onChange={event => setEdit(event.target.value)} aria-label={`Edit ${source.toLowerCase()} text`} autoFocus /><div className="edit-actions">
            <button className="button button-small button-secondary" onClick={() => setEdit(null)}>Cancel</button>
            <button className="button button-small button-primary" onClick={saveEvidence}><Check size={15} /> Save and rerate</button>
          </div></>
        : <div className="document-lines" aria-label={`${source} source text`}>{documents[source].split(/\r?\n/).map((text, index) => <div key={index} className={index + 1 === highlight ? 'highlight-line' : undefined}><span>{index + 1}</span><code>{text || ' '}</code></div>)}</div>}
      <div className="source-foot"><span role="status">{notice}</span>{edit === null && documents[source] !== load.documents[source] && <button className="text-button" onClick={() => { updateDocument(source, load.documents[source]); setNotice('Original evidence restored.') }}><RotateCcw size={14} /> Restore original</button>}</div>
    </div>}
    {tab === 'Draft' && audit.status !== 'approve' && <>
      <div className="detail-body draft-body">
        <h3>{draftTitle}</h3>
        <p>The draft includes the calculated variance or review issues and the source lines used for this decision.</p>
        <button className="text-button" aria-expanded={showRawDraft} onClick={() => setShowRawDraft(!showRawDraft)}>{showRawDraft ? 'Hide text' : 'Preview text'} <ChevronRight size={14} /></button>
        {showRawDraft && <pre className="draft-preview">{draftAudit(load, audit)}</pre>}
      </div>
      <div className="detail-footer"><button className="button button-primary" onClick={downloadDraft}><Download size={16} /> Download draft</button></div>
    </>}
  </section>
}

function VisitTimeline({ audit }: { audit: Audit }) {
  if (!audit.checkIn || !audit.checkOut || !audit.rated || audit.elapsedMinutes === null) return null
  const visit = (audit.checkOut.value - audit.checkIn.value) / 60000
  if (!visit) return null
  const parts = [
    { label: 'Early', minutes: visit - audit.elapsedMinutes, color: '#94a3b8' },
    { label: 'Free', minutes: audit.elapsedMinutes - audit.rated.chargeableMinutes, color: '#34816f' },
    { label: 'Billable', minutes: audit.rated.chargeableMinutes, color: '#e7a52f' },
  ].filter(part => part.minutes > 0)
  return <div className="visit-timeline">
    <div className="visit-track" aria-hidden="true">
      {parts.map(p => <i key={p.label} style={{ flex: p.minutes, background: p.color }} />)}
    </div>
    <div className="visit-legend">
      {parts.map(p => <span key={p.label}><i style={{ background: p.color }} />{p.label} {p.minutes} min</span>)}
    </div>
  </div>
}

function CitationLink({ citation, openCitation }: { citation: Citation; openCitation: (citation: Citation) => void }) {
  const shortName = citation.source === 'Gate log' ? 'Gate' : citation.source
  return <button className="citation" onClick={() => openCitation(citation)} title={citation.text} aria-label={`Open ${citation.source}, line ${citation.line}`}>{shortName} L{citation.line}</button>
}

function CalcRow({ title, value, citation, openCitation }: { title: string; value: string; citation?: Citation; openCitation?: (citation: Citation) => void }) {
  return <div className="calc-row"><span>{title}</span>{citation && openCitation && <CitationLink citation={citation} openCitation={openCitation} />}<strong>{value}</strong></div>
}

function Benchmark({ onBack }: { onBack: () => void }) {
  const { dockproof, baseline, loads, disputes } = benchmark
  const rows = [
    ['Correct decisions', `${dockproof.correctRoutes}/${loads}`, `${baseline.correctRoutes}/${loads}`],
    ['False approvals', dockproof.falseApprovals, baseline.falseApprovals],
    ['Exact dispute amounts', `${dockproof.exactDisputes}/${disputes}`, `${baseline.exactDisputes}/${disputes}`],
    ['Correctly flagged dispute dollars', money(dockproof.recoveredCents), money(baseline.recoveredCents)],
    ['Unsupported dispute dollars', money(dockproof.falseDisputeCents), money(baseline.falseDisputeCents)],
    ['Routed to manual review', dockproof.reviewCount, baseline.reviewCount],
  ]
  return <>
    <div className="page-heading">
      <div><div className="eyebrow">Evaluation</div><h1>Synthetic benchmark</h1><p>Compare DockProof with a permissive gate-time calculator across {loads} labeled cases.</p></div>
      <button className="button button-secondary" onClick={onBack}><LayoutGrid size={16} /> Back to workbench</button>
    </div>
    <div className="stats">
      <Stat icon={<FileText />} label="Labeled cases" value={String(loads)} sub="Reproducible synthetic fixtures" />
      <Stat icon={<CircleAlert />} label="False approvals" value={String(dockproof.falseApprovals)} sub={`${baseline.falseApprovals} with the naive baseline`} variant="amber" />
      <Stat icon={<FileCheck2 />} label="Correctly flagged dollars" value={money(dockproof.recoveredCents)} sub={`Of ${money(benchmark.expectedDisputeCents)} expected`} variant="green" />
    </div>
    <section className="panel data-panel">
      <div className="queue-heading"><div><div className="section-kicker">Evaluation results</div><h2>Decision and dollar accuracy</h2></div></div>
      <div className="table-scroll"><table><thead><tr><th>Metric</th><th>DockProof</th><th>Naive baseline</th></tr></thead><tbody>
        {rows.map(([label, actual, comparison]) => <tr key={label}><th scope="row">{label}</th><td><strong>{actual}</strong></td><td>{comparison}</td></tr>)}
      </tbody></table></div>
    </section>
    <section className="panel benchmark-notes">
      <div><h3>Baseline method</h3><p>The baseline starts the clock at gate check-in, rounds to the contract increment and approves when it cannot calculate a charge. It ignores the cap, appointment and source agreement.</p></div>
      <div><h3>Reproduce the evaluation</h3><p>Run <code>npm run benchmark</code> to score the included fixtures. These hand-labeled synthetic cases exercise the policy and do not measure production performance.</p></div>
    </section>
  </>
}
