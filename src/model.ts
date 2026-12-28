export const sources = ['Invoice', 'Contract', 'Appointment', 'Gate log'] as const
export type Source = typeof sources[number]
export type Documents = Record<Source, string>
export type Status = 'approve' | 'dispute' | 'hold'

export interface Citation {
  source: Source
  line: number
  text: string
}

export interface Fact<T> {
  value: T
  citation: Citation
}

export interface Load {
  id: string
  carrier: string
  facility: string
  documents: Documents
  expected: { status: Status; allowedCents: number | null; disputeCents?: number }
}

export interface Terms {
  freeMinutes: number
  incrementMinutes: number
  rateCents: number
  capCents: number
}

const feeExamples = {
  detention: [
    'detention', 'truck detention', 'driver detention', 'dock detention', 'loading detention',
    'unloading detention', 'detention origin', 'detention destination', 'carrier detention',
    'driver wait time', 'dock wait time', 'wait at shipper', 'waiting time pickup',
    'waiting time delivery', 'wait time after appointment', 'excess truck wait',
    'origin truck wait', 'detn time', 'detention accessorial',
  ],
  other: [
    'layover', 'overnight layover', 'driver layover', 'layover fee', 'fuel surcharge',
    'diesel adjustment', 'fuel levy', 'stop off', 'additional stop', 'extra stop charge',
    'lumper', 'unload labor', 'lumper reimbursement', 'toll pass through', 'pallet exchange',
    'truck ordered not used', 'tonu', 'redelivery', 'storage fee', 'linehaul', 'line haul',
  ],
} as const

type FeeClass = keyof typeof feeExamples

function ngrams(text: string) {
  const normalized = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `
  const result = new Set<string>()
  for (const size of [3, 4]) {
    for (let offset = 0; offset <= normalized.length - size; offset++) {
      result.add(normalized.slice(offset, offset + size))
    }
  }
  return result
}

const training = (Object.keys(feeExamples) as FeeClass[]).flatMap(label =>
  feeExamples[label].map(example => ({ label, grams: ngrams(example) })),
)

export function classifyFee(text: string) {
  // A near neighbor can still have the opposite financial meaning. Leave
  // credits, negations and bundled services to the reviewer, even on a close match.
  const adjustment = /\b(?:no|non|not|without|credit|credited|waive[dr]?|void(?:ed)?|reversal|reverse[ds]?|refund(?:ed)?|cancel(?:led|ed|lation)?|denied|unapproved|excluded|discount|adjustment)\b/i
  const bundle = /\b(?:fuel|lumper|layover|plus|and|bundle[d]?)\b|[+&/]/i
  // The clock here covers driver time, not equipment rental or port storage.
  const equipment = /\b(?:container|trailer|chassis|demurrage|per diem|equipment|railcar|storage)\b/i
  const query = ngrams(text)
  const scores = { detention: 0, other: 0 }
  for (const { label, grams } of training) {
    let shared = 0
    for (const gram of query) {
      if (grams.has(gram)) shared++
    }
    const similarity = shared / (query.size + grams.size - shared)
    scores[label] = Math.max(scores[label], similarity || 0)
  }
  const best = scores.detention >= scores.other ? 'detention' : 'other'
  const second = best === 'detention' ? 'other' : 'detention'
  const score = scores[best]
  const margin = score - scores[second]
  const conflicting = best === 'detention' &&
    (adjustment.test(text) || bundle.test(text) || equipment.test(text))
  const label = !conflicting && score >= 0.37 && margin >= 0.2 ? best : 'ambiguous'
  return { label, score, margin } as const
}

function parseDollars(text: string) {
  if (!/^\$?\d{1,7}(?:\.\d{2})?$/.test(text)) return null
  const [dollars, cents = '00'] = text.replace('$', '').split('.')
  return Number(dollars) * 100 + Number(cents)
}

function parseMinutes(text: string) {
  return /^\d{1,4}$/.test(text) ? Number(text) : null
}

function parseTime(text: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(Z|[+-]\d{2}:\d{2})$/.exec(text)
  if (!match) return null
  const [, year, month, day, hour, minute] = match.map(Number)
  const wallTime = new Date(Date.UTC(year, month - 1, day, hour, minute))
  if (
    wallTime.getUTCFullYear() !== year || wallTime.getUTCMonth() !== month - 1 ||
    wallTime.getUTCDate() !== day || wallTime.getUTCHours() !== hour ||
    wallTime.getUTCMinutes() !== minute
  ) return null
  const timestamp = Date.parse(text)
  return Number.isFinite(timestamp) ? timestamp : null
}

const identity = (value: string) => value || null

export function rateDetention(minutes: number, terms: Terms) {
  const chargeableMinutes = Math.max(0, minutes - terms.freeMinutes)
  const increments = Math.ceil(chargeableMinutes / terms.incrementMinutes)
  const beforeCapCents = increments * terms.rateCents
  return {
    chargeableMinutes, increments, beforeCapCents,
    cents: Math.min(beforeCapCents, terms.capCents),
  }
}

export function auditLoad(load: Load, documents = load.documents) {
  const issues: { message: string; citations: Citation[] }[] = []
  const used: Citation[] = []
  function field<T>(source: Source, key: string, parse: (value: string) => T | null): Fact<T> | null {
    const matching: Citation[] = []
    documents[source].split(/\r?\n/).forEach((text, index) => {
      const colon = text.indexOf(':')
      if (colon >= 0 && text.slice(0, colon).trim().toLowerCase() === key.toLowerCase()) {
        matching.push({ source, line: index + 1, text })
      }
    })
    used.push(...matching)
    if (matching.length !== 1) {
      issues.push({
        message: matching.length ? `Multiple ${key.toLowerCase()} entries in ${source.toLowerCase()}.` : `Missing ${key.toLowerCase()} in ${source.toLowerCase()}.`,
        citations: matching,
      })
      return null
    }
    const [citation] = matching
    const value = parse(citation.text.slice(citation.text.indexOf(':') + 1).trim())
    if (value === null) {
      issues.push({ message: `Invalid ${key.toLowerCase()} in ${source.toLowerCase()}.`, citations: [citation] })
      return null
    }
    return { value, citation }
  }

  const ids = sources.map(source => field(source, 'Shipment', identity))
  const currency = field('Invoice', 'Currency', identity)
  const carrier = field('Invoice', 'Carrier', identity)
  const locations = [field('Contract', 'Facility', identity), field('Appointment', 'Facility', identity)]
  const normalize = (text: string) => text.replace(/\s+/g, ' ').toLowerCase()
  if (currency && currency.value.toUpperCase() !== 'USD') {
    issues.push({ message: 'Only USD charges can be compared to this rate sheet.', citations: [currency.citation] })
  }
  if (carrier && normalize(carrier.value) !== normalize(load.carrier)) {
    issues.push({ message: 'Invoice carrier differs from the booked carrier.', citations: [carrier.citation] })
  }
  for (const location of locations) {
    if (location && normalize(location.value) !== normalize(load.facility)) {
      issues.push({ message: 'Facility differs from the booked stop.', citations: [location.citation] })
    }
  }
  const fee = field('Invoice', 'Fee', identity)
  const amount = field('Invoice', 'Amount', parseDollars)
  // Never include a foreign or unknown currency in the USD workbench total.
  const billed = currency?.value.toUpperCase() === 'USD' ? amount : null
  const free = field('Contract', 'Free minutes', parseMinutes)
  const increment = field('Contract', 'Increment minutes', parseMinutes)
  const rate = field('Contract', 'Rate per increment', parseDollars)
  const cap = field('Contract', 'Maximum charge', parseDollars)
  const rule = field('Contract', 'Clock starts', identity)
  const appointment = field('Appointment', 'Scheduled', parseTime)
  const checkIn = field('Gate log', 'Check-in', parseTime)
  const checkOut = field('Gate log', 'Check-out', parseTime)
  const feeMatch = fee ? classifyFee(fee.value) : null
  const validIds = ids.filter(id => id !== null)
  if (validIds.some(id => id.value !== load.id)) {
    issues.push({ message: 'Shipment IDs do not match the load record.', citations: validIds.map(id => id.citation) })
  }
  if (feeMatch && feeMatch.label !== 'detention') {
    issues.push({
      message: feeMatch.label === 'other' ? 'Fee appears outside the detention policy.' : 'Fee description is ambiguous. Confirm the accessorial type.',
      citations: fee ? [fee.citation] : [],
    })
  }
  if (rule && rule.value.toLowerCase() !== 'later of appointment and check-in') {
    issues.push({ message: 'The contract uses an unsupported clock start rule.', citations: [rule.citation] })
  }
  if (increment && increment.value === 0) {
    issues.push({ message: 'Charge increment must be greater than zero.', citations: [increment.citation] })
  }
  if (checkOut && checkIn && checkOut.value < checkIn.value) {
    issues.push({ message: 'Gate check-out occurs before check-in.', citations: [checkIn.citation, checkOut.citation] })
  }

  const terms = free && increment && rate && cap && increment.value > 0 ? {
    freeMinutes: free.value, incrementMinutes: increment.value, rateCents: rate.value, capCents: cap.value,
  } : null
  const clockStart = appointment && checkIn
    ? appointment.value >= checkIn.value ? appointment : checkIn
    : null
  const elapsedMinutes = clockStart && checkOut ? Math.max(0, (checkOut.value - clockStart.value) / 60000) : null
  const rated = !issues.length && terms && elapsedMinutes !== null ? rateDetention(elapsedMinutes, terms) : null
  const delta = billed && rated ? billed.value - rated.cents : null
  if (delta !== null && delta < 0) {
    issues.push({ message: 'The invoice is below the contract calculation. Confirm the billed amount.', citations: billed ? [billed.citation] : [] })
  }
  const status: Status = issues.length ? 'hold' : delta && delta > 0 ? 'dispute' : 'approve'
  return {
    status, issues, terms, billed, fee, feeMatch, rated, delta, elapsedMinutes, clockStart,
    appointment, checkIn, checkOut, evidence: used,
  }
}

export type Audit = ReturnType<typeof auditLoad>

export function simulateDock(audit: Audit, improvementMinutes: number) {
  if (audit.status === 'hold' || !audit.rated || !audit.terms || audit.elapsedMinutes === null) return null
  const rated = rateDetention(Math.max(0, audit.elapsedMinutes - Math.max(0, Math.round(improvementMinutes))), audit.terms)
  return { cents: rated.cents, savingsCents: audit.rated.cents - rated.cents }
}

export function naiveBaseline(load: Load) {
  function value(source: Source, key: string) {
    const line = load.documents[source].split('\n').find(text => text.startsWith(key + ':'))
    return line?.slice(key.length + 1).trim() ?? ''
  }
  const billed = parseDollars(value('Invoice', 'Amount'))
  const billedCents = billed ?? 0
  const checkIn = parseTime(value('Gate log', 'Check-in'))
  const checkOut = parseTime(value('Gate log', 'Check-out'))
  const free = parseMinutes(value('Contract', 'Free minutes'))
  const increment = parseMinutes(value('Contract', 'Increment minutes'))
  const rate = parseDollars(value('Contract', 'Rate per increment'))
  // A permissive pay-by-default comparator; starts at gate-in and omits cap and reconciliation.
  if (checkIn === null || checkOut === null || free === null || !increment || rate === null) {
    return { status: 'approve' as Status, disputeCents: 0 }
  }
  const minutes = Math.max(0, (checkOut - checkIn) / 60000 - free)
  const disputeCents = Math.max(0, billedCents - Math.ceil(minutes / increment) * rate)
  return { status: disputeCents ? 'dispute' as Status : 'approve' as Status, disputeCents }
}

export function runBenchmark(loads: Load[]) {
  function measure(kind: 'dockproof' | 'baseline') {
    let correctRoutes = 0
    let falseApprovals = 0
    let exactDisputes = 0
    let recoveredCents = 0
    let falseDisputeCents = 0
    let reviewCount = 0
    for (const load of loads) {
      const audit = auditLoad(load)
      const actual = kind === 'dockproof'
        ? { status: audit.status, disputeCents: audit.status === 'dispute' ? audit.delta ?? 0 : 0 }
        : naiveBaseline(load)
      const expected = load.expected
      const expectedDispute = expected.disputeCents ?? 0
      if (actual.status === expected.status) correctRoutes++
      if (actual.status === 'hold') reviewCount++
      if (actual.status === 'approve' && expected.status !== 'approve') falseApprovals++
      if (expectedDispute > 0 && actual.disputeCents === expectedDispute) exactDisputes++
      recoveredCents += Math.min(actual.disputeCents, expectedDispute)
      falseDisputeCents += Math.max(0, actual.disputeCents - expectedDispute)
    }
    return { correctRoutes, falseApprovals, exactDisputes, recoveredCents, falseDisputeCents, reviewCount }
  }
  return {
    loads: loads.length, disputes: loads.filter(load => load.expected.status === 'dispute').length,
    expectedDisputeCents: loads.reduce((total, load) => total + (load.expected.disputeCents ?? 0), 0),
    dockproof: measure('dockproof'), baseline: measure('baseline'),
  }
}

export function money(cents: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100)
}

export function draftAudit(load: Load, audit: Audit) {
  const dispute = audit.status === 'dispute'
  const subject = dispute ? 'Detention invoice dispute' : 'Detention supporting evidence request'
  const opening = dispute && audit.billed && audit.rated && audit.delta !== null
    ? `Please issue a corrected detention invoice for ${money(audit.rated.cents)}. The invoice shows ${money(audit.billed.value)}, a difference of ${money(audit.delta)}.`
    : 'Please confirm or supply the evidence below so we can complete this detention review.'
  const rationale = dispute && audit.rated && audit.terms
    ? [`Contract calculation: ${audit.elapsedMinutes} minutes less ${audit.terms.freeMinutes} free minutes. ${audit.rated.chargeableMinutes} billable minutes round up to ${audit.rated.increments} × ${audit.terms.incrementMinutes}-minute increments at ${money(audit.terms.rateCents)} per increment, subject to a ${money(audit.terms.capCents)} cap.`]
    : audit.issues.map(issue => `- ${issue.message}`)
  return [
    `Subject: ${subject} | ${load.id}`, '', `To: ${load.carrier} billing team`, '',
    opening, '', ...rationale, '', 'Source evidence', '',
    ...audit.evidence.map(citation => `- ${citation.source}, line ${citation.line}: ${citation.text.trim()}`),
  ].join('\n')
}
