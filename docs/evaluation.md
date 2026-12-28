# When should an invoice go to review?

The expensive failure in this demo is a confident decision on the wrong evidence. A carrier can bill the right amount for a different load. A credit can look like a fee. A trailer can wait longer than its driver. DockProof puts these cases in a review queue before calculating a dispute.

## One invoice, two decisions

On **DP-1048**, the truck arrived at 07:40 for an 08:00 appointment and left at 11:47. The contract starts the clock at the later of arrival and appointment. Of the 227 elapsed minutes, 120 are free. That leaves 107 minutes, billed in four started 30-minute blocks at $62.50 each.

| Question | Calculation | Result |
| --- | --- | ---: |
| What should the carrier have charged? | Four blocks at $62.50, below the $375 cap | $250.00 |
| How much is in dispute? | $437.50 invoiced less $250 allowed | $187.50 |
| What if the truck had left 30 minutes sooner? | 77 billable minutes, or three blocks | $187.50 |
| How much valid cost could the dock avoid? | One fewer block | $62.50 |

The last figure is a scenario estimate. Only the invoice variance belongs in the dispute. Compare DP-1045, where 30 minutes saved still leaves the load at its cap.

## Three different checks

Run `npm ci`, `npm test` and `npm run benchmark` from the repository root.

1. **Decisions and amounts.** [24 synthetic cases](../src/data.ts) have explicit routes and amounts. The comparison is intentionally simple. It starts at check-in, omits the cap, skips evidence reconciliation, and defaults to approval on missing inputs. Its $245 of correct flags excludes $125 of unsupported flags. A false approval includes any approval of a case labeled for dispute **or review**, even if the actual amount due is unknown. DockProof sends 11 of the 24 cases to review. These cases exercise known requirements and regressions. They cannot establish production accuracy.
2. **Fee descriptions.** [36 additional strings](../tests/aliases.test.ts) test a different question. Can a label enter the driver detention calculation at all? 13 of 18 in-scope strings match and five require review. All 18 unsupported examples stay outside automatic pricing. Early versions accepted both “Container detention” and “Trailer detention.” Equipment terms now trigger review. These are development examples, so there is no claim of out-of-sample performance.
3. **Billing arithmetic.** [A running meter](../tests/boundaries.test.ts) counts charges one minute at a time without using the production rounding formula. The comparison spans 721 durations, four free periods, five increments, three rates and four caps, totaling 173,040 combinations. These checks cover the calculation only.

## Before using new carriers

Collect de-identified documents and have reviewers independently label the applicable clause, evidence lines, decision and amount. Keep carriers and layout families separate across development and evaluation. Replay the policy without taking action. Measure incorrect approvals, unsupported disputes, missed overcharge dollars and manual reviews per hundred invoices by carrier. Inspect the errors that cost the most before changing the similarity threshold. Preserve a separate final evaluation set.
