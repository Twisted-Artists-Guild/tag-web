import assert from 'node:assert/strict'
import test from 'node:test'
import { friendControls, friendRequest, friendsErrorMessage, friendStatusUrl, statusAfter } from './friends.js'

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
