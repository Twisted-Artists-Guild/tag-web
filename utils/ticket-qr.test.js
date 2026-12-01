import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BADGE_SHARE, EMBLEM_SHARE, LOGO_SHARE, isAllowedImageUrl, overlayLayout, ticketFileName } from './ticket-qr.js'

test('the logo and the event badge share one emblem in the middle of the image', () => {
  const layout = overlayLayout(640)
  assert.equal(layout.emblem.size, 128)
  assert.equal(layout.emblem.left, (640 - 128) / 2)
  assert.equal(layout.logo.size, 90)
  assert.deepEqual([layout.logo.left, layout.logo.top], [layout.emblem.left, layout.emblem.top])
  // The badge sits over the logo's bottom-right corner and stays inside the emblem.
  assert.equal(layout.badge.left + layout.badge.size, layout.emblem.left + layout.emblem.size)
  assert.equal(layout.badge.top + layout.badge.size, layout.emblem.top + layout.emblem.size)
  assert.ok(layout.badge.left < layout.logo.left + layout.logo.size)
})

test('the emblem is small and keeps clear of the corners, where scanners look for their patterns', () => {
  assert.ok(EMBLEM_SHARE ** 2 < 0.05, 'covers far less than error correction can repair')
  assert.ok(LOGO_SHARE <= EMBLEM_SHARE && BADGE_SHARE <= EMBLEM_SHARE)
  const layout = overlayLayout(640)
  const edge = layout.emblem.left + layout.emblem.size
  assert.ok(layout.emblem.left > 640 * 0.35 && edge < 640 * 0.65)
})

test('a tiny or invalid size still gives a usable layout', () => {
  assert.equal(overlayLayout(0).size, 64)
  assert.equal(overlayLayout('abc').size, 64)
  assert.equal(overlayLayout(undefined).size, 64)
})

test('only https addresses on the platform storage, or listed hosts, may be fetched', () => {
  assert.equal(isAllowedImageUrl('https://tagpics.blob.core.windows.net/a/b.png'), true)
  assert.equal(isAllowedImageUrl('https://cdn.example.org/b.png', 'cdn.example.org, other.test'), true)
  assert.equal(isAllowedImageUrl('https://cdn.example.org/b.png'), false)
  assert.equal(isAllowedImageUrl('http://tagpics.blob.core.windows.net/b.png'), false)
  assert.equal(isAllowedImageUrl('https://user:pw@tagpics.blob.core.windows.net/b.png'), false)
  assert.equal(isAllowedImageUrl('https://tagpics.blob.core.windows.net:8443/b.png'), false)
  assert.equal(isAllowedImageUrl('https://blob.core.windows.net.evil.test/b.png'), false)
  assert.equal(isAllowedImageUrl('https://169.254.169.254/latest'), false)
  assert.equal(isAllowedImageUrl('file:///etc/passwd'), false)
  assert.equal(isAllowedImageUrl(''), false)
  assert.equal(isAllowedImageUrl(null), false)
})

test('attachment names are safe and readable', () => {
  assert.equal(ticketFileName(1, 'General Admission'), 'ticket-1-general-admission.png')
  assert.equal(ticketFileName(2, '../../etc/passwd'), 'ticket-2-etc-passwd.png')
  assert.equal(ticketFileName(3, ''), 'ticket-3-ticket.png')
  assert.equal(ticketFileName(4, 'x'.repeat(100)).length, 'ticket-4-'.length + 40 + '.png'.length)
})
