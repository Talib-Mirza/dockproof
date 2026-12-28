import assert from 'node:assert/strict'
import test from 'node:test'
import { benchmarkLoads, featuredLoads } from '../src/data'
import { auditLoad, classifyFee, draftAudit, runBenchmark, simulateDock } from '../src/model'

test('matches the independently labeled route, contract dollars and dispute amount for every scenario', () => {
  for (const load of benchmarkLoads) {
    const audit = auditLoad(load)
    assert.equal(audit.status, load.expected.status, load.id)
    assert.equal(audit.rated?.cents ?? null, load.expected.allowedCents, load.id)
    assert.equal(audit.status === 'dispute' ? audit.delta : 0, load.expected.disputeCents, load.id)
  }
})

test('the selected audit traces money and clock start back to their raw text lines', () => {
  const load = featuredLoads[0]
  const audit = auditLoad(load)
  assert.equal(audit.elapsedMinutes, 227)
  assert.equal(audit.clockStart?.citation.source, 'Appointment')
  assert.equal(audit.rated?.chargeableMinutes, 107)
  assert.equal(audit.billed?.citation.text, 'Amount: $437.50')
  for (const citation of audit.evidence) {
    assert.equal(citation.text, load.documents[citation.source].split('\n')[citation.line - 1])
  }
})

test('editing source text rerates the load and refreshes the citation', () => {
  const load = featuredLoads[0]
  const documents = {
    ...load.documents,
    Invoice: load.documents.Invoice.replace('$437.50', '$250.00'),
  }
  const rated = auditLoad(load, documents)
  assert.equal(rated.status, 'approve')
  assert.equal(rated.billed?.citation.text, 'Amount: $250.00')
  assert.equal(auditLoad(load).status, 'dispute')
})

test('adding missing proof can resolve a hold without modifying the original fixture', () => {
  const load = featuredLoads[2]
  assert.equal(auditLoad(load).status, 'hold')
  const documents = {
    ...load.documents,
    'Gate log': load.documents['Gate log'] + '\nCheck-out: 2026-07-16T11:47-05:00',
  }
  assert.equal(auditLoad(load, documents).status, 'approve')
})

test('fee alias nearest-neighbor model generalizes and abstains', () => {
  const known = classifyFee('Dock detention time')
  assert.equal(known.label, 'detention')
  assert.ok(known.score < 1)
  assert.equal(classifyFee('Diesel surcharge').label, 'other')
  assert.equal(classifyFee('Delay bundle').label, 'ambiguous')
})

test('a dock scenario rerates verified loads and does not use a billing discrepancy as savings', () => {
  const audit = auditLoad(featuredLoads[0])
  assert.deepEqual(simulateDock(audit, 30), { cents: 18750, savingsCents: 6250 })
  assert.deepEqual(simulateDock(audit, 0), { cents: 25000, savingsCents: 0 })
  assert.deepEqual(simulateDock(audit, 300), { cents: 0, savingsCents: 25000 })
  assert.equal(audit.delta, 18750)
  const underbilling = benchmarkLoads.find(load => load.id === 'DP-1037')!
  assert.equal(simulateDock(auditLoad(underbilling), 30), null)
  assert.equal(simulateDock(auditLoad(featuredLoads[2]), 30), null)
})

test('exported drafts contain source references and actionable review language', () => {
  const dispute = draftAudit(featuredLoads[0], auditLoad(featuredLoads[0]))
  assert.match(dispute, /corrected detention invoice for \$250\.00/)
  assert.match(dispute, /difference of \$187\.50/)
  assert.match(dispute, /Invoice, line 7: Amount: \$437\.50/)
  const request = draftAudit(featuredLoads[2], auditLoad(featuredLoads[2]))
  assert.match(request, /supporting evidence request/)
  assert.match(request, /Missing check-out in gate log/)
})

test('benchmark keeps correctly flagged dollars and unsupported dispute dollars separate', () => {
  const result = runBenchmark(benchmarkLoads)
  assert.equal(result.expectedDisputeCents, 57500)
  assert.deepEqual(result.dockproof, {
    correctRoutes: 24, falseApprovals: 0, exactDisputes: 6,
    recoveredCents: 57500, falseDisputeCents: 0, reviewCount: 11,
  })
  assert.deepEqual(result.baseline, {
    correctRoutes: 10, falseApprovals: 13, exactDisputes: 2,
    recoveredCents: 24500, falseDisputeCents: 12500, reviewCount: 0,
  })
})
