import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  kindLabel,
  loadEventNotifications,
  markAllEventNotificationsRead,
  markEventNotificationRead,
  normalizeEventNotification,
  normalizeEventNotifications,
  safeDirectionsUrl,
  safeInternalPath,
} from './event-notifications.js'

const raw = (extra = {}) => ({
  UserNotificationID: 5,
  Kind: 'Reminder2h',
  Title: 'Starting soon: Class',
  Body: 'Class starts in about 2 hours.',
  Url: '/tickets/12',
  DirectionsUrl: 'https://www.google.com/maps/search/?api=1&query=Test%20Hall',
  Pinned: true,
  HighPriority: true,
  Read: false,
  CreatedAt: '2026-08-11T17:00:00Z',
  EventID: 3,
  ...extra,
})

test('only links inside this site, or a map search, are ever kept', () => {
  assert.equal(safeInternalPath('/tickets/12'), '/tickets/12')
  for (const bad of ['//evil.test/x', 'https://evil.test', 'javascript:alert(1)', '/a\\b', '/a\u0000b', '', null, 'tickets/1']) assert.equal(safeInternalPath(bad), '', String(bad))
  assert.equal(safeDirectionsUrl('https://www.google.com/maps/search/?api=1&query=Hall%2C%20Atlanta'), 'https://www.google.com/maps/search/?api=1&query=Hall%2C%20Atlanta')
  for (const bad of ['https://evil.test/maps/search/?api=1&query=x', 'http://www.google.com/maps/search/?api=1&query=x', 'https://www.google.com/maps/search/?api=1&query=a b', 'javascript:1', '']) assert.equal(safeDirectionsUrl(bad), '', bad)
})

test('a notification is read in either casing, with its label, link and flags', () => {
  const n = normalizeEventNotification(raw())
  assert.deepEqual([n.id, n.label, n.href, n.pinned, n.highPriority, n.read, n.eventId], [5, 'Reminder', '/tickets/12', true, true, false, 3])
  assert.ok(n.directionsUrl.startsWith('https://www.google.com/maps/'))
  const lower = normalizeEventNotification({ userNotificationID: 6, kind: 'EventCancelled', title: 't', body: 'b', url: '/events/x', read: true })
  assert.deepEqual([lower.id, lower.label, lower.href, lower.read], [6, 'Cancelled', '/events/x', true])
})

test('an unsafe link in a notification is dropped, never shown as a link', () => {
  const n = normalizeEventNotification(raw({ Url: 'https://evil.test/phish', DirectionsUrl: 'https://evil.test/maps' }))
  assert.equal(n.href, '')
  assert.equal(n.directionsUrl, '')
})

test('every kind has a label, and an unknown one is just an event', () => {
  for (const kind of ['TicketPurchased', 'EventPublished', 'EventUpdated', 'EventCancelled', 'Reminder24h', 'Reminder2h', 'Reminder30m', 'ContentReportNew']) assert.notEqual(kindLabel(kind), 'Event', kind)
  assert.equal(kindLabel('Mystery'), 'Event')
  assert.equal(kindLabel(null), 'Event')
})

test('a moderation notice keeps its portal link and label', () => {
  const n = normalizeEventNotification(raw({ Kind: 'ContentReportNew', Title: 'New content report to review', Body: 'New Listing report.', Url: '/portal/staff/moderation', Pinned: false, HighPriority: false, EventID: null }))
  assert.deepEqual([n.label, n.href, n.eventId, n.read], ['Moderation', '/portal/staff/moderation', null, false])
})

test('the handled and reviewed notices have their own labels and links', () => {
  assert.equal(kindLabel('ContentReportHandled'), 'Moderation')
  assert.equal(kindLabel('ContentReportReviewed'), 'Report update')
  const reviewed = normalizeEventNotification(raw({ Kind: 'ContentReportReviewed', Title: 'Your report was reviewed', Url: '/portal/user', Pinned: false, HighPriority: false, EventID: null }))
  assert.deepEqual([reviewed.label, reviewed.href], ['Report update', '/portal/user'])
})

test('friend notices are labelled Friends and open the Friends page', () => {
  for (const kind of ['FriendRequestReceived', 'FriendRequestAccepted']) assert.equal(kindLabel(kind), 'Friends', kind)
  const received = normalizeEventNotification(raw({ Kind: 'FriendRequestReceived', Title: 'New friend request', Body: 'Ann sent you a friend request.', Url: '/portal/user/friends', Pinned: false, HighPriority: false, EventID: null }))
  assert.deepEqual([received.label, received.href, received.eventId], ['Friends', '/portal/user/friends', null])
})

test('a list drops rows without an id or title, and a bad response is safe', () => {
  const data = normalizeEventNotifications({ UnreadCount: 2, Items: [raw(), raw({ UserNotificationID: null }), raw({ UserNotificationID: 9, Title: '' }), null] })
  assert.equal(data.unreadCount, 2)
  assert.equal(data.items.length, 1)
  assert.deepEqual(normalizeEventNotifications(null), { unreadCount: 0, items: [] })
})

test('the calls use the notification endpoints, keep the limit sensible, and never throw', async () => {
  const calls = []
  const fetchFn = async (path, init) => { calls.push([init.method, path]); return new Response(JSON.stringify({ unreadCount: 1, items: [raw()] }), { status: 200 }) }
  const loaded = await loadEventNotifications({ limit: 10, fetchFn })
  await loadEventNotifications({ limit: 9999, fetchFn })
  await loadEventNotifications({ limit: 0, fetchFn })
  await markAllEventNotificationsRead({ fetchFn: async (path, init) => { calls.push([init.method, path]); return new Response(null, { status: 204 }) } })
  await markEventNotificationRead({ id: 7, fetchFn: async (path, init) => { calls.push([init.method, path]); return new Response(null, { status: 204 }) } })
  assert.equal(loaded.data.items.length, 1)
  assert.deepEqual(calls, [['GET', '/api/notifications?limit=10'], ['GET', '/api/notifications?limit=50'], ['GET', '/api/notifications?limit=20'], ['POST', '/api/notifications/read-all'], ['POST', '/api/notifications/7/read']])

  assert.equal((await loadEventNotifications({ fetchFn: async () => new Response('', { status: 401 }) })).message, 'Sign in to see your notifications.')
  assert.match((await loadEventNotifications({ fetchFn: async () => { throw new Error('offline') } })).message, /connection/)
  assert.equal((await markAllEventNotificationsRead({ fetchFn: async () => new Response(null, { status: 204 }) })).ok, true)
})
