import assert from 'node:assert/strict'
import test from 'node:test'
import { HEARTBEAT_INTERVAL_MS, presenceLabel, shouldSendHeartbeat } from './presence.js'

test('a heartbeat is sent only while the tab is visible and not too often', () => {
  const now = 1_000_000
  assert.equal(shouldSendHeartbeat({ now, lastSentAt: undefined, visible: true }), true)
  assert.equal(shouldSendHeartbeat({ now, lastSentAt: undefined, visible: false }), false)
  assert.equal(shouldSendHeartbeat({ now, lastSentAt: now - 1000, visible: true }), false)
  assert.equal(shouldSendHeartbeat({ now, lastSentAt: now - HEARTBEAT_INTERVAL_MS, visible: true }), true)
  assert.equal(shouldSendHeartbeat({ now, lastSentAt: now - HEARTBEAT_INTERVAL_MS * 5, visible: false }), false)
})

test('presenceLabel says online, how long ago, or nothing', () => {
  const now = Date.parse('2026-01-01T12:00:00Z')
  const ago = (minutes) => new Date(now - minutes * 60000).toISOString()
  assert.equal(presenceLabel({ online: true, lastSeenAt: ago(1) }, now), 'Online')
  assert.equal(presenceLabel({ online: false, lastSeenAt: ago(0) }, now), 'Last seen 1 minute ago')
  assert.equal(presenceLabel({ online: false, lastSeenAt: ago(7) }, now), 'Last seen 7 minutes ago')
  assert.equal(presenceLabel({ online: false, lastSeenAt: ago(60) }, now), 'Last seen 1 hour ago')
  assert.equal(presenceLabel({ online: false, lastSeenAt: ago(60 * 5) }, now), 'Last seen 5 hours ago')
  assert.equal(presenceLabel({ online: false, lastSeenAt: ago(60 * 24 * 3) }, now), 'Last seen 3 days ago')
  assert.equal(presenceLabel({ online: false, lastSeenAt: ago(60 * 24 * 90) }, now), 'Last seen a while ago')
  assert.equal(presenceLabel({ online: false, lastSeenAt: null }, now), '')
  assert.equal(presenceLabel({ online: false, lastSeenAt: 'not a date' }, now), '')
  assert.equal(presenceLabel({ lastSeenAt: new Date(now + 3600000).toISOString() }, now), '')
  assert.equal(presenceLabel(null, now), '')
})
