import { benchmarkLoads } from './data'
import { money, runBenchmark } from './model'

const result = runBenchmark(benchmarkLoads)
const { dockproof, baseline } = result
console.log(`DockProof synthetic benchmark | ${result.loads} labeled scenarios`)
console.log(`Expected dispute amount: ${money(result.expectedDisputeCents)}\n`)
console.table({
  'Correct routes': { DockProof: dockproof.correctRoutes, 'Naive baseline': baseline.correctRoutes },
  'False approvals': { DockProof: dockproof.falseApprovals, 'Naive baseline': baseline.falseApprovals },
  'Exact dispute amounts': { DockProof: `${dockproof.exactDisputes}/${result.disputes}`, 'Naive baseline': `${baseline.exactDisputes}/${result.disputes}` },
  'Correctly flagged dollars': { DockProof: money(dockproof.recoveredCents), 'Naive baseline': money(baseline.recoveredCents) },
  'Unsupported dispute dollars': { DockProof: money(dockproof.falseDisputeCents), 'Naive baseline': money(baseline.falseDisputeCents) },
  'Sent to manual review': { DockProof: dockproof.reviewCount, 'Naive baseline': baseline.reviewCount },
})
