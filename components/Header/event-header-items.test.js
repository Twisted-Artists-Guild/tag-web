import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sortHeaderItems, toEventHeaderItems } from './event-header-items.js'

const event = (extra = {}) => ({ id: 1, title: 'Starting soon: Class', body: 'b', href: '/tickets/3', createdAt: '2026-08-11T10:00:00Z', pinned: false, read: false, ...extra })

test('event notifications become bell items with their link, pin and unread state', () => {
  const [item] = toEventHeaderItems([event({ pinned: true })], (iso) => `rel(${iso})`, '/avatar.png')
  assert.deepEqual([item.type, item.href, item.title, item.pinned, item.unread, item.avatar, item.time], ['events', '/tickets/3', 'Starting soon: Class', true, true, '/avatar.png', 'rel(2026-08-11T10:00:00Z)'])
  assert.equal(toEventHeaderItems([event({ href: '', read: true })], () => '', 'a')[0].href, '/tickets')
  assert.equal(toEventHeaderItems([event({ read: true })], () => '', 'a')[0].unread, false)
  assert.deepEqual(toEventHeaderItems(null, () => '', 'a'), [])
})

test('a moderation notice becomes a bell item that opens the moderation portal', () => {
  const [item] = toEventHeaderItems([event({ title: 'New content report to review', href: '/portal/staff/moderation' })], () => '', 'a')
  assert.deepEqual([item.href, item.title, item.unread], ['/portal/staff/moderation', 'New content report to review', true])
})

test('pinned items come first, then the newest, and the input is left alone', () => {
  const items = [
    { id: 'old', createdAt: '2026-08-11T08:00:00Z' },
    { id: 'pinned-old', createdAt: '2026-08-10T08:00:00Z', pinned: true },
    { id: 'new', createdAt: '2026-08-11T12:00:00Z' },
    { id: 'pinned-new', createdAt: '2026-08-11T09:00:00Z', pinned: true },
    { id: 'no-date' },
  ]
  const copy = items.map((item) => item.id)
  assert.deepEqual(sortHeaderItems(items).map((item) => item.id), ['pinned-new', 'pinned-old', 'new', 'old', 'no-date'])
  assert.deepEqual(items.map((item) => item.id), copy)
})
