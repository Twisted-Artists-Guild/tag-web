import { test } from 'node:test'
import assert from 'node:assert/strict'
import { describeTicketStatus, describeTicketWhen, loadMyTicket, loadMyTickets, normalizeMyTicket, normalizeMyTickets, splitMyTickets } from './my-tickets.js'

const raw = (extra = {}) => ({
  EventTicketID: 7,
  TicketIdentifier: '20260811_1700_class_3f9a0c1d5e7b42a6b8c0d1e2f3a4b5c6',
  Status: 'Active',
  TicketType: 'General',
  AttendeeName: 'Alex',
  UnitPriceCents: 0,
  Event: { EventId: 3, Title: 'Class', Path: 'class', VenueName: 'Hall', ImageUrl: 'https://x.blob.core.windows.net/a.png', StartTime: '2026-08-11T17:00:00Z', EndTime: '2026-08-11T19:00:00Z' },
  ...extra,
})

test('a ticket is read in either casing, and only an active ticket with an identifier has a QR code', () => {
  const ticket = normalizeMyTicket(raw())
  assert.deepEqual([ticket.id, ticket.eventTitle, ticket.venueName, ticket.ticketType, ticket.hasQr], [7, 'Class', 'Hall', 'General', true])
  assert.equal(normalizeMyTicket({ eventTicketID: 8, status: 'Active', ticketIdentifier: 'x', event: { title: 'Lower' } }).eventTitle, 'Lower')
  assert.equal(normalizeMyTicket(raw({ Status: 'Used' })).hasQr, false)
  assert.equal(normalizeMyTicket(raw({ TicketIdentifier: null })).hasQr, false)
})

test('a response with no tickets, bad rows or nothing at all is safe', () => {
  assert.deepEqual(normalizeMyTickets(null), { qrAvailable: false, tickets: [] })
  const data = normalizeMyTickets({ QrAvailable: true, Tickets: [raw(), { Status: 'Active' }, null] })
  assert.equal(data.qrAvailable, true)
  assert.equal(data.tickets.length, 1)
})

test('every status has a label, and an unknown one is shown as it came', () => {
  assert.equal(describeTicketStatus('Active').label, 'Valid')
  assert.equal(describeTicketStatus('Used').label, 'Checked in')
  assert.equal(describeTicketStatus('Refunded').tone, 'badge-warning')
  assert.equal(describeTicketStatus('Weird').label, 'Weird')
  assert.equal(describeTicketStatus('').label, 'Unknown')
})

test('tickets are split into upcoming (soonest first) and past (latest first); a running event is upcoming', () => {
  const now = new Date('2026-08-11T18:00:00Z')
  const make = (id, start, end) => ({ id, startTime: start, endTime: end })
  const { upcoming, past } = splitMyTickets([
    make(1, '2026-08-01T10:00:00Z', '2026-08-01T12:00:00Z'),
    make(2, '2026-09-01T10:00:00Z', '2026-09-01T12:00:00Z'),
    make(3, '2026-08-11T17:00:00Z', '2026-08-11T19:00:00Z'),
    make(4, '2026-07-01T10:00:00Z', '2026-07-01T12:00:00Z'),
  ], now)
  assert.deepEqual(upcoming.map((t) => t.id), [3, 2])
  assert.deepEqual(past.map((t) => t.id), [1, 4])
  assert.deepEqual(splitMyTickets(null), { upcoming: [], past: [] })
})

test('the date reads like the rest of the site, with a fallback', () => {
  assert.match(describeTicketWhen({ startTime: '2026-08-11T17:00:00Z' }), /Aug 11, 2026 · 5:00 PM/)
  assert.equal(describeTicketWhen({ startTime: '' }), 'Date to be announced')
})

test('one ticket loads by id, and a bad id, someone else\'s ticket or a failure is explained, never thrown', async () => {
  const ok = await loadMyTicket({ id: '7', fetchFn: async (path) => { assert.equal(path, '/api/tickets/mine/7'); return new Response(JSON.stringify(raw()), { status: 200 }) } })
  assert.equal(ok.data.id, 7)
  for (const id of ['x', 0, -1, 1.5, null]) assert.equal((await loadMyTicket({ id, fetchFn: async () => { throw new Error('not called') } })).message, 'That ticket was not found.')
  assert.equal((await loadMyTicket({ id: 7, fetchFn: async () => new Response('', { status: 404 }) })).message, 'That ticket was not found.')
  assert.equal((await loadMyTicket({ id: 7, fetchFn: async () => new Response('', { status: 401 }) })).message, 'Sign in to see your ticket.')
  assert.equal((await loadMyTicket({ id: 7, fetchFn: async () => new Response('{}', { status: 200 }) })).ok, false)
  assert.equal((await loadMyTicket({ id: 7, fetchFn: async () => new Response('nope', { status: 200 }) })).ok, false)
  assert.match((await loadMyTicket({ id: 7, fetchFn: async () => { throw new Error('offline') } })).message, /connection/)
})

test('loading reads the list, tells a signed-out visitor to sign in, and never throws', async () => {
  const ok = await loadMyTickets({ fetchFn: async () => new Response(JSON.stringify({ qrAvailable: true, tickets: [raw()] }), { status: 200 }) })
  assert.equal(ok.data.tickets.length, 1)
  const out = await loadMyTickets({ fetchFn: async () => new Response('', { status: 401 }) })
  assert.equal(out.message, 'Sign in to see your tickets.')
  const bad = await loadMyTickets({ fetchFn: async () => new Response('not json', { status: 200 }) })
  assert.equal(bad.ok, false)
  const down = await loadMyTickets({ fetchFn: async () => { throw new Error('offline') } })
  assert.match(down.message, /connection/)
})
