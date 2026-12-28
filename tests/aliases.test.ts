import assert from 'node:assert/strict'
import test from 'node:test'
import { classifyFee } from '../src/model'

// Diagnostic set, separate from the reference phrases and invoice fixtures.
// These are invented labels, not a sample of carrier traffic. A missed match
// costs reviewer time. A wrong acceptance lets the wrong rule price a charge.
const inScope = [
  'Detention at origin', 'Dock wait time (delivery)', 'Waiting time at receiver',
  'Driver detention - pickup', 'Origin wait time', 'Detention (unload)',
  'DRVR DETN', 'Wait time - truck', 'Detntion', 'Pickup detention charge',
  'Detention at consignee', 'Excess wait @ shipper', 'Truck wait at dock',
  'Delay at unloading dock', 'Dwell time - driver', 'Driver wait (delivery)',
  'Receiving detention', 'Detention fee / truck',
]

const needsReview = [
  'Overnight at customer', 'Container detention', 'Storage, 2 days',
  'Chassis rental', 'Re-delivery fee', 'Accessorials misc.', 'Lift gate delivery',
  'Pallet handling', 'Weekend layover', 'Dock service', 'Order cancelled',
  'Lumper receipt', 'Reweigh ticket', 'Trailer detention', 'Excess mileage',
  'Detention credit memo', 'Detention & unloading labor', 'Driver delay adjustment',
]

test('report fee-label coverage and block unsupported automatic matches', t => {
  const entersRating = (text: string) => classifyFee(text).label === 'detention'
  const misses = inScope.filter(label => !entersRating(label))
  const unsafe = needsReview.filter(entersRating)
  t.diagnostic(`Matched ${inScope.length - misses.length}/${inScope.length} in-scope labels. Sent to review: ${misses.join(', ')}`)
  t.diagnostic(`Accepted ${unsafe.length}/${needsReview.length} unsupported labels.`)
  assert.deepEqual(unsafe, [])
  assert.ok(inScope.length - misses.length >= 13, 'in-scope label coverage regressed')
})
