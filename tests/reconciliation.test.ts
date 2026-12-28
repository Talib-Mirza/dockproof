import assert from 'node:assert/strict'
import test from 'node:test'
import { featuredLoads } from '../src/data'
import { auditLoad, simulateDock, type Source } from '../src/model'

const example = featuredLoads[0]
function edited(source: Source, before: string, after: string) {
  const doc = example.documents[source]
  assert.ok(doc.includes(before), 'test must edit an existing line')
  return auditLoad(example, { ...example.documents, [source]: doc.replace(before, after) })
}

test('wrong currency, carrier or dock blocks a decision and identifies the offending line', () => {
  const changes: [Source, string, string][] = [
    ['Invoice', 'USD', 'CAD'],
    ['Invoice', example.carrier, 'Wrong carrier'],
    ['Contract', example.facility, 'Cleveland, OH'],
    ['Appointment', example.facility, 'Cleveland, OH'],
  ]
  for (const [source, before, after] of changes) {
    const result = edited(source, before, after)
    assert.equal(result.status, 'hold')
    if (after === 'CAD') assert.equal(result.billed, null)
    assert.equal(result.rated, null)
    assert.equal(simulateDock(result, 30), null)
    assert.ok(result.issues.some(i => i.citations.some(c => c.source === source && c.text.includes(after))))
  }
})

test('detention-like labels do not override credits, waivers, negations or combined services', () => {
  for (const label of ['Detention credit', 'Detention waived', 'No detention', 'Non-detention', 'Detention + fuel', 'Detention and layover']) {
    const result = edited('Invoice', 'Dock detention time', label)
    assert.equal(result.status, 'hold', label)
    assert.equal(result.delta, null)
  }
})

test('a duplicate amount with an extra space cannot bypass conflict detection', () => {
  const result = edited('Invoice', 'Amount:', 'AMOUNT : $9.99\nAmount:')
  assert.equal(result.status, 'hold')
  assert.deepEqual(result.issues[0].citations.map(c => c.line), [7, 8])
})
