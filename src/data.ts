import type { Load, Status, Documents, Source } from './model'

interface Scenario {
  carrier?: string
  facility?: string
  fee?: string
  appointment?: string
  checkIn?: string
  checkOut?: string | null
  free?: number
  increment?: number
  rate?: string
  cap?: string
  changes?: Partial<Record<Source, [string, string]>>
}

const stamp = (time: string) => time.includes('T') ? time : `2026-07-16T${time}-05:00`

function load(
  number: number,
  amount: string,
  status: Status,
  allowedCents: number | null,
  disputeCents: number,
  scenario: Scenario = {},
): Load {
  const id = `DP-${number}`
  const carrier = scenario.carrier ?? 'Prairie Motor Freight'
  const facility = scenario.facility ?? 'Joliet, IL'
  const documents: Documents = {
    Invoice: [
      'CARRIER ACCESSORIAL INVOICE',
      `Carrier: ${carrier}`, `Invoice: INV-${number + 2400}`, `Shipment: ${id}`, '',
      `Fee: ${scenario.fee ?? 'Truck detention'}`, `Amount: $${amount}`, 'Currency: USD',
    ].join('\n'),
    Contract: [
      'SHIPPER RATE CONFIRMATION / ACCESSORIAL ADDENDUM',
      `Shipment: ${id}`, `Facility: ${facility}`, '',
      `Free minutes: ${scenario.free ?? 120}`, 'Clock starts: Later of appointment and check-in',
      `Increment minutes: ${scenario.increment ?? 30}`,
      `Rate per increment: $${scenario.rate ?? '62.50'}`, `Maximum charge: $${scenario.cap ?? '375.00'}`,
    ].join('\n'),
    Appointment: [
      'DOCK APPOINTMENT CONFIRMATION', `Shipment: ${id}`, `Facility: ${facility}`,
      'Dock door: 17', `Scheduled: ${stamp(scenario.appointment ?? '08:00')}`,
    ].join('\n'),
    'Gate log': [
      'GATE ACTIVITY / SIGNED RECEIPT', `Shipment: ${id}`,
      `Check-in: ${stamp(scenario.checkIn ?? '07:40')}`,
      scenario.checkOut === null
        ? 'Receiving note: Exit signature has not been filed.'
        : `Check-out: ${stamp(scenario.checkOut ?? '11:47')}`,
    ].join('\n'),
  }
  for (const [source, [before, after]] of Object.entries(scenario.changes ?? {})) {
    documents[source as Source] = documents[source as Source].replace(before, after)
  }
  return { id, carrier, facility, documents, expected: { status, allowedCents, disputeCents } }
}

// Expected decisions and amounts are fixture labels, defined independently of auditLoad.
export const featuredLoads = [
  load(1048, '437.50', 'dispute', 25000, 18750, { carrier: 'Northline Freight', fee: 'Dock detention time' }),
  load(1047, '125.00', 'approve', 12500, 0, { carrier: 'Vantage Transport', checkIn: '08:15', checkOut: '11:03', facility: 'Gary, IN' }),
  load(1046, '250.00', 'hold', null, 0, { carrier: 'Meridian Carriers', checkOut: null, facility: 'Joliet, IL' }),
  load(1045, '500.00', 'dispute', 37500, 12500, { carrier: 'Blue Arc Logistics', checkIn: '08:00', checkOut: '14:30', facility: 'Kenosha, WI' }),
  load(1044, '62.50', 'approve', 6250, 0, { carrier: 'Westbound Express', fee: 'Driver waiting time', checkIn: '08:00', checkOut: '10:28', facility: 'Gary, IN' }),
  load(1043, '187.50', 'hold', null, 0, { carrier: 'Ridgeline Haulage', fee: 'Delay bundle', facility: 'Kenosha, WI' }),
  load(1042, '187.50', 'dispute', 12500, 6250, { carrier: 'Northline Freight', checkOut: '10:34' }),
  load(1041, '62.50', 'approve', 6250, 0, { carrier: 'Vantage Transport', fee: 'Detn time charge', checkIn: '08:00', checkOut: '10:18', facility: 'Gary, IN' }),
]

export const benchmarkLoads = [
  ...featuredLoads,
  load(1040, '187.50', 'dispute', 12500, 6250, { checkOut: '11:00' }),
  load(1039, '0.00', 'approve', 0, 0, { checkOut: '10:00' }),
  load(1038, '62.50', 'approve', 6250, 0, { checkOut: '10:01' }),
  load(1037, '25.00', 'hold', 6250, 0, { checkOut: '10:15' }),
  load(1036, '187.50', 'hold', null, 0, { changes: { 'Gate log': ['Shipment: DP-1036', 'Shipment: DP-1039'] } }),
  load(1035, '125.00', 'hold', null, 0, { changes: { Contract: ['Increment minutes: 30', 'Increment minutes: 0'] } }),
  load(1034, '125.00', 'hold', null, 0, { changes: { Invoice: ['Amount: $125.00', 'Amount: $125.00\nAmount: $187.50'] } }),
  load(1033, '125.00', 'hold', null, 0, { checkIn: '09:00', checkOut: '08:52' }),
  load(1032, '125.00', 'hold', null, 0, { fee: 'Diesel surcharge' }),
  load(1031, '240.00', 'dispute', 16000, 8000, {
    checkIn: '08:00', checkOut: '11:02', free: 60, increment: 45, rate: '80.00', cap: '160.00',
  }),
  load(1030, '125.00', 'approve', 12500, 0, {
    appointment: '2026-07-16T13:00Z', checkIn: '2026-07-16T06:20-07:00', checkOut: '2026-07-16T16:10Z',
  }),
  load(1029, '125.00', 'approve', 12500, 0, {
    appointment: '2026-07-16T23:00-05:00', checkIn: '2026-07-16T22:30-05:00', checkOut: '2026-07-17T01:48-05:00',
  }),
  load(1028, '125.00', 'hold', null, 0, { changes: { Appointment: ['2026-07-16T08:00-05:00', '2026-02-30T08:00-05:00'] } }),
  load(1027, '62.50', 'hold', null, 0, { changes: { Contract: ['Later of appointment and check-in', 'Gate check-in only'] } }),
  load(1026, '150.00', 'dispute', 9250, 5750, {
    fee: 'Detention at receiver', checkOut: '10:01', rate: '92.50', cap: '440.00',
  }),
  load(1025, '150.00', 'hold', null, 0, { fee: 'Facility time', changes: { Appointment: ['Scheduled:', 'Proposed:'] } }),
]
