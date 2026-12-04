import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultRange, reconciliationMessage, reportUrl } from './event-staff-report.js'

test('the default range is the last 30 days', () => {
  assert.deepEqual(defaultRange(30, new Date('2027-08-20T12:00:00Z')), { from: '2027-07-21', to: '2027-08-20' })
})

test('the report URL makes the end day inclusive and refuses bad ranges', () => {
  const url = new URL(reportUrl({ from: '2027-08-01', to: '2027-08-02' }), 'http://x')
  assert.equal(url.searchParams.get('from'), '2027-08-01T00:00:00.000Z')
  assert.equal(url.searchParams.get('to'), '2027-08-03T00:00:00.000Z')
  assert.equal(reportUrl({ from: '2027-08-05', to: '2027-08-01' }), '')
  assert.equal(reportUrl({ from: '2025-01-01', to: '2027-08-01' }), '')
  assert.equal(reportUrl({ from: 'nope', to: '2027-08-01' }), '')
})

test('the reconciliation message says whether it balances', () => {
  assert.match(reconciliationMessage({ balanced: true }), /agree/)
  assert.match(reconciliationMessage({ balanced: false, ticketCount: 3, transactionQuantity: 2, differenceCents: 0 }), /3 tickets vs 2/)
})
