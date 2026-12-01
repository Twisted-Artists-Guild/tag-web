import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildScanRequest,
  canCheckInWithRole,
  createScanGate,
  describeScan,
  deviceLabel,
  loadCheckInSummary,
  normalizeScan,
  normalizeSummary,
  submitScan,
  summaryLabel,
} from './check-in.js'

const answer = (extra = {}) => ({
  Result: 'Admitted',
  Admitted: true,
  Message: 'Welcome in!',
  Ticket: { EventTicketID: 7, TicketIdentifier: '20260811_1700_class_abc', TicketType: 'General', AttendeeName: 'Alex Buyer', StartTime: '2026-08-11T19:00:00Z' },
  ...extra,
})

test('a welcome is only a welcome when the API said admitted', () => {
  assert.equal(normalizeScan(answer()).admitted, true)
  assert.equal(normalizeScan(answer({ Admitted: false })).admitted, false)
  assert.equal(normalizeScan({ Result: 'AlreadyUsed', Admitted: true }).admitted, false)
  assert.equal(normalizeScan({ result: 'Admitted', admitted: true, ticket: { attendeeName: 'Lower' } }).ticket.attendee, 'Lower')
})

test('every result has a colour and a title, and an unknown or missing answer is an error', () => {
  const tones = { Admitted: 'success', AlreadyUsed: 'warning', TooEarly: 'warning', WrongDate: 'warning', Ended: 'error', NotActive: 'error', EventNotActive: 'error', WrongEvent: 'error', NotFound: 'error', Invalid: 'error' }
  for (const [result, tone] of Object.entries(tones)) {
    const scan = normalizeScan({ Result: result })
    assert.equal(scan.tone, tone, result)
    assert.ok(scan.title, result)
  }
  assert.equal(normalizeScan({ Result: 'Mystery' }).tone, 'error')
  assert.equal(normalizeScan(null).tone, 'error')
  assert.equal(normalizeScan(null).admitted, false)
})

test('the scanner shows who it is, the date, and for a used ticket when and by whom', () => {
  const welcome = describeScan(normalizeScan(answer()))
  assert.deepEqual(welcome.lines, ['Alex Buyer · General', 'Tue, Aug 11, 2026 · 7:00 PM'])

  const used = describeScan(normalizeScan(answer({ Result: 'AlreadyUsed', Admitted: false, CheckedInAt: '2026-08-11T23:30:00Z', CheckedInBy: 'jo' })), 'en-US')
  assert.ok(used.lines.some((line) => /^Checked in at .+ by jo$/.test(line)), used.lines.join('|'))

  const early = describeScan(normalizeScan(answer({ Result: 'TooEarly', Admitted: false, OpensAtUtc: '2026-08-11T21:30:00Z' })), 'en-US')
  assert.ok(early.lines.some((line) => /^Check-in opens at /.test(line)))
  assert.deepEqual(describeScan(normalizeScan({ Result: 'Invalid', Message: 'x' })).lines, [])
})

test('the same code is not sent twice in a row, and only one scan is sent at a time', () => {
  const gate = createScanGate({ cooldownMs: 3000 })
  assert.equal(gate.start('CODE-A', 0), true)
  assert.equal(gate.start('CODE-B', 100), false, 'one at a time')
  gate.done()
  assert.equal(gate.start('CODE-A', 1000), false, 'same code too soon')
  assert.equal(gate.start('CODE-B', 1000), true)
  gate.done()
  assert.equal(gate.start('CODE-A', 3500), true, 'after the cooldown')
  gate.done()
  for (const bad of ['', '   ', null, undefined, 'x'.repeat(401)]) assert.equal(gate.start(bad, 99999), false)
})

test('the request carries the code, the chosen date and a short device label', () => {
  assert.deepEqual(buildScanRequest({ code: ' TAGT1.1.x.k1.sig ', occurrenceId: '12', deviceInfo: 'Mobile Chrome on Android' }), { code: 'TAGT1.1.x.k1.sig', occurrenceId: 12, deviceInfo: 'Mobile Chrome on Android' })
  assert.deepEqual(buildScanRequest({ code: 'c' }), { code: 'c' })
  assert.equal(buildScanRequest({ code: 'c', deviceInfo: 'x'.repeat(500) }).deviceInfo.length, 200)
  assert.equal(deviceLabel('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'), 'Mobile Chrome on Android')
  assert.equal(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605 Version/17 Mobile Safari/604'), 'Mobile Safari on iOS')
  assert.equal(deviceLabel(''), 'Browser on unknown device')
})

test('the summary is read in either casing and worded plainly', () => {
  const summary = normalizeSummary({ Total: 40, CheckedIn: 12, Recent: [{ EventCheckInID: 1, ScannedAt: '2026-08-11T23:30:00Z', AttendeeName: 'Alex', TicketType: 'GA' }] })
  assert.equal(summaryLabel(summary), '12 of 40 checked in')
  assert.equal(summary.recent[0].attendee, 'Alex')
  assert.equal(summaryLabel(normalizeSummary(null)), '0 of 0 checked in')
})

test('only the check-in role and above may open the scanner', () => {
  for (const role of ['CheckIn', 'Staff', 'Admin', 'Owner']) assert.equal(canCheckInWithRole(role), true, role)
  for (const role of ['ReadOnly', 'None', '', null, undefined, 'owner']) assert.equal(canCheckInWithRole(role), false, String(role))
})

test('the calls use the check-in endpoints, and every failure is explained, never thrown', async () => {
  const calls = []
  const fetchFn = async (path, init) => { calls.push([init.method, path, init.body]); return new Response(JSON.stringify(answer()), { status: 200 }) }
  const scan = await submitScan({ eventId: 9, code: 'C', occurrenceId: 4, deviceInfo: 'D', fetchFn })
  await loadCheckInSummary({ eventId: 9, occurrenceId: 4, fetchFn })
  await loadCheckInSummary({ eventId: 9, fetchFn })
  assert.equal(scan.data.admitted, true)
  assert.deepEqual(calls.map((call) => call.slice(0, 2)), [['POST', '/api/event/9/check-ins'], ['GET', '/api/event/9/check-ins/summary?occurrenceId=4'], ['GET', '/api/event/9/check-ins/summary']])
  assert.equal(calls[0][2], '{"code":"C","occurrenceId":4,"deviceInfo":"D"}')

  for (const [status, expected] of [[401, /Sign in/], [403, /not allowed/], [404, /not found/], [503, /not set up/]]) {
    const refused = await submitScan({ eventId: 9, code: 'C', fetchFn: async () => new Response('', { status }) })
    assert.equal(refused.ok, false)
    assert.match(refused.message, expected)
  }
  const down = await submitScan({ eventId: 9, code: 'C', fetchFn: async () => { throw new Error('offline') } })
  assert.match(down.message, /connection/)
  const junk = await submitScan({ eventId: 9, code: 'C', fetchFn: async () => new Response('<html>', { status: 200 }) })
  assert.equal(junk.ok, false)
})
