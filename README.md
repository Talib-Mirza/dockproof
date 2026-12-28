# DockProof

[**Open the live demo**](https://talib-mirza.github.io/dockproof/) · [Evaluation and failure cases](docs/evaluation.md)

**How much should the shipper dispute, and how much could the warehouse prevent?** On the first example, the carrier billed $437.50. The evidence supports $250.00. A faster unload could have reduced the valid charge by another $62.50.

DockProof audits carrier detention invoices against rate confirmations, scheduled appointments, and gate records. It routes each synthetic load to approve, dispute, or hold and links its decision back to the source text. A separate dock simulator estimates what faster turnaround could save on contract-rated charges.

[![DockProof audit queue showing the appointment, free time and billable minutes behind the disputed charge](docs/workbench.png)](https://talib-mirza.github.io/dockproof/)

## Run locally

Use Node.js 22.12 or later.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Use `npm test` for the test suite, `npm run benchmark` for the evaluation, and `npm run build` to produce the static app in `dist/`. `npm run preview` serves that build locally. The app runs in the browser with bundled fonts and sample data. It uses no API keys, backend, or external runtime services. Evidence edits last for the current session in the app and are discarded on refresh.

## Try the workbench

1. Open **DP-1048**. Its invoice bills **$437.50**. The 08:00 appointment starts the clock after the 07:40 gate-in. The 11:47 gate-out leaves 107 billable minutes after the two-hour allowance. Four 30-minute increments at $62.50 allow **$250.00**, so the draft disputes **$187.50**.
2. Open a citation to see the original line, then edit the invoice amount in **Evidence** to `$250.00` and save. The load moves to approve. Use **Restore original** to rerun the dispute case.
3. Open **DP-1046** to review a hold for a missing gate-out. Download the evidence request or add a `Check-out: 2026-07-16T11:47-05:00` line to the gate log. Draft downloads do not send messages.
4. Open **Dock simulator** and compare 0 to 30 minutes of turnaround improvement. For DP-1048, a 30-minute improvement reduces the contract charge from $250.00 to $187.50, saving **$62.50**. That estimate uses the same rating policy as the audit and is separate from the $187.50 billing dispute.

## How a decision is made

- **Extract and reconcile.** The parser reads labeled lines from four editable documents and retains the source, line number, and raw text of each extracted field. It checks shipment identifiers on all four documents and verifies USD, carrier, and facility where present in the document schema.
- **Classify the fee.** A nearest-neighbor classifier compares character trigrams and four-grams against a small labeled reference set. It uses the strongest Jaccard similarity in each class and requires a score of at least 0.37 and a margin of at least 0.20 before accepting a label. Credits, bundles, and equipment-related descriptions that look like detention are held. The displayed similarity measures text overlap. The classifier supplies no numbers or timestamps.
- **Rate the charge.** The clock starts at the later of appointment and gate-in. Subtract contractual free time, round any remaining time up to the next billing increment, multiply by the rate, and apply the cap. Timestamps include their offsets and all monetary arithmetic uses integer cents.
- **Route and rerate.** Verified matches are approved, positive billing variances are disputed, and incomplete, conflicting, ambiguous, or underbilled cases are held. The simulator reduces the eligible elapsed time and applies the same policy to each rated load outside the hold queue.

## Reproducible benchmark

`npm run benchmark` scores 24 labeled synthetic fixtures, including the eight workbench loads. The labels are assigned in the fixture source. Cases cover free-time and increment boundaries, multiple offsets, midnight crossings, charge caps, ambiguous fees, duplicated amounts, missing evidence, and conflicting shipment identifiers.

| Metric | DockProof | Naive baseline |
| --- | ---: | ---: |
| Correct routes | 24/24 | 10/24 |
| False approvals | 0 | 13 |
| Exact dispute amounts | 6/6 | 2/6 |
| Correctly flagged dispute dollars | $575.00 | $245.00 |
| Unsupported dispute dollars | $0.00 | $125.00 |
| Routed to manual review | 11/24 | 0/24 |

The baseline uses gate-in and gate-out and applies free time and increment rounding. It disputes positive differences and defaults to approve if it cannot calculate a charge. It skips appointment timing, charge caps, fee classification, and cross-document reconciliation. A false approval is an approval on a case labeled dispute or hold. Correctly flagged dollars count the overlap between flagged and expected dispute amounts per load. Unsupported dollars capture any excess.

These figures describe the checked-in fixtures. The corpus is hand-built around the tested policy and shares its document format. It does not estimate accuracy or savings on real freight invoices.

## Scope and tradeoffs

The demo uses a strict labeled-text schema, USD and a single flat per-increment detention rule. New source formats need an adapter. Scanned records would need OCR or another extraction layer with the same line- or region-level evidence requirement. The fee model can miss new vocabulary, and its thresholds were selected for the demo. A production evaluation would need a blinded corpus stratified by carrier and accessorial type. The simulator applies the selected time reduction equally to each eligible load. Weather, appointment changes, throughput constraints, and behavioral responses are outside its calculation.

`src/model.ts` contains the audit logic, classification, simulation, and evaluation. `src/data.ts` contains the synthetic fixtures and their expected outcomes. `src/App.tsx` renders the workbench, simulator, and benchmark using the same model as the CLI.
