import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildTicketEmail, escapeHtml } from './ticket-email.js'

const ticket = (extra = {}) => ({
  identifier: '20260811_1700_class_3f9a0c1d5e7b42a6b8c0d1e2f3a4b5c6',
  ticketType: 'General',
  eventTitle: 'Pottery Class',
  venueName: 'Peachtree Gallery',
  startTime: '2026-08-11T17:00:00Z',
  fileName: 'ticket-1-general.png',
  ...extra,
})

test('the email has the event, date, venue, identifier and a link to My Tickets', () => {
  const mail = buildTicketEmail({ name: 'Alex', orderNumber: 'TAG-ABC123', tickets: [ticket()], siteUrl: 'https://example.org/' })
  assert.equal(mail.subject, 'Your ticket for Pottery Class')
  for (const part of ['Hi Alex,', 'Pottery Class', 'Aug 11, 2026 · 5:00 PM', 'Peachtree Gallery', '20260811_1700_class_3f9a', 'order TAG-ABC123', 'ticket-1-general.png', 'https://example.org/tickets']) {
    assert.ok(mail.text.includes(part), `text: ${part}`)
  }
  assert.ok(mail.html.includes('href="https://example.org/tickets"'))
  assert.ok(mail.html.includes('Pottery Class'))
})

test('the subject follows the number of tickets and events', () => {
  assert.equal(buildTicketEmail({ tickets: [ticket(), ticket({ identifier: 'b' })], siteUrl: 'https://x.test' }).subject, 'Your 2 tickets for Pottery Class')
  assert.equal(buildTicketEmail({ tickets: [ticket(), ticket({ eventTitle: 'Open Mic' })], siteUrl: 'https://x.test' }).subject, 'Your 2 tickets are confirmed')
  assert.equal(buildTicketEmail({ tickets: [], siteUrl: 'https://x.test' }).subject, 'Your tickets are confirmed')
  assert.match(buildTicketEmail({ tickets: [ticket()], siteUrl: 'https://x.test' }).text, /^Hi,/)
})

test('anything a person typed is escaped in the HTML', () => {
  const mail = buildTicketEmail({ name: '<img src=x onerror=alert(1)>', orderNumber: '"><script>', tickets: [ticket({ eventTitle: '<script>alert(1)</script>', venueName: 'A & B' })], siteUrl: 'https://x.test' })
  assert.ok(!mail.html.includes('<script>'))
  assert.ok(!mail.html.includes('<img'))
  assert.ok(mail.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'))
  assert.ok(mail.html.includes('A &amp; B'))
  assert.equal(escapeHtml(null), '')
  assert.equal(escapeHtml(`'"&<>`), '&#39;&quot;&amp;&lt;&gt;')
})
