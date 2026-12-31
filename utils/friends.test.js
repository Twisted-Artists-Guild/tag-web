import assert from 'node:assert/strict'
import test from 'node:test'
import { friendControls, friendListUrl, friendName, friendProfileHref, friendRequest, friendsErrorMessage, friendStatusUrl, navbarFriendRows, pageCount, statusAfter } from './friends.js'

test('navbarFriendRows keeps the API order, links to profiles and labels presence', () => {
  const now = Date.parse('2026-01-01T12:00:00Z')
  const rows = navbarFriendRows([
    { userId: 2, username: 'ben', displayName: 'Ben B', online: true, lastSeenAt: '2026-01-01T11:59:00Z' },
    { userId: 3, username: 'cat', displayName: 'Cat', online: false, lastSeenAt: '2026-01-01T11:50:00Z' },
    { userId: 4, username: '', displayName: 'No handle', online: false, lastSeenAt: null },
    { userId: 'x', username: 'bad' },
    null,
  ], now)
  assert.deepEqual(rows.map((row) => row.key), ['Friend:2', 'Friend:3', 'Friend:4'])
  assert.deepEqual(rows.map((row) => row.online), [true, false, false])
  assert.deepEqual(rows.map((row) => row.meta), ['Online', 'Last seen 10 minutes ago', ''])
  assert.equal(rows[0].href, '/user/ben')
  assert.equal(rows[2].href, '/portal/user/friends')
  assert.equal(rows[0].title, 'Ben B')
  assert.deepEqual(navbarFriendRows(undefined), [])
})

test('friendListUrl builds a safe paged address for each list', () => {
  assert.equal(friendListUrl('friends'), '/api/friends?page=1&pageSize=10')
  assert.equal(friendListUrl('incoming', 3, 5), '/api/friends/requests/incoming?page=3&pageSize=5')
  assert.equal(friendListUrl('outgoing', 0, 5000), '/api/friends/requests/outgoing?page=1&pageSize=100')
  assert.equal(friendListUrl('friends', 'x', 'y'), '/api/friends?page=1&pageSize=10')
  assert.throws(() => friendListUrl('everyone'))
})

test('pageCount is at least one page', () => {
  assert.equal(pageCount(0), 1)
  assert.equal(pageCount(10), 1)
  assert.equal(pageCount(11), 2)
  assert.equal(pageCount(95, 10), 10)
  assert.equal(pageCount(undefined), 1)
})

test('friendName and friendProfileHref handle missing data', () => {
  assert.equal(friendName({ userId: 3, username: 'cat', displayName: ' Cat C ' }), 'Cat C')
  assert.equal(friendName({ userId: 3, username: 'cat', displayName: '' }), 'cat')
  assert.equal(friendName({ userId: 3 }), 'Member 3')
  assert.equal(friendProfileHref({ username: 'cat lover' }), '/user/cat%20lover')
  assert.equal(friendProfileHref({ username: ' ' }), '')
  assert.equal(friendProfileHref(null), '')
})

test('friendStatusUrl needs a valid member id', () => {
  assert.equal(friendStatusUrl(7), '/api/friends/status/7')
  assert.equal(friendStatusUrl('12'), '/api/friends/status/12')
  assert.throws(() => friendStatusUrl(0))
  assert.throws(() => friendStatusUrl('abc'))
})

test('friendRequest builds the right call and never sends the caller id', () => {
  const request = friendRequest('request', 5)
  assert.equal(request.url, '/api/friends/request')
  assert.equal(request.options.method, 'POST')
  assert.deepEqual(JSON.parse(request.options.body), { userId: 5 })

  for (const action of ['accept', 'reject', 'cancel']) {
    assert.equal(friendRequest(action, 5).url, `/api/friends/${action}`)
  }

  const remove = friendRequest('remove', 5)
  assert.equal(remove.url, '/api/friends/5')
  assert.equal(remove.options.method, 'DELETE')

  assert.throws(() => friendRequest('poke', 5))
  assert.throws(() => friendRequest('request', -1))
})

test('statusAfter predicts the relationship after each action', () => {
  assert.equal(statusAfter('request'), 'RequestSent')
  assert.equal(statusAfter('accept'), 'Friends')
  for (const action of ['reject', 'cancel', 'remove']) assert.equal(statusAfter(action), 'None')
})

test('friendControls matches each relationship', () => {
  assert.deepEqual(friendControls('None').actions.map((a) => a.action), ['request'])
  assert.deepEqual(friendControls('RequestSent').actions.map((a) => a.action), ['cancel'])
  assert.deepEqual(friendControls('RequestReceived').actions.map((a) => a.action), ['accept', 'reject'])
  const friends = friendControls('Friends')
  assert.equal(friends.label, 'Friends')
  assert.equal(friends.actions[0].confirm, true)
  assert.equal(friendControls('Self'), null)
  assert.equal(friendControls(undefined), null)
})

test('friendsErrorMessage prefers the API message', () => {
  assert.equal(friendsErrorMessage(409, JSON.stringify({ message: 'You are already friends.' })), 'You are already friends.')
  assert.equal(friendsErrorMessage(401, ''), 'Please sign in to manage friends.')
  assert.equal(friendsErrorMessage(500, 'oops'), 'Could not update your friends. Please try again.')
})
