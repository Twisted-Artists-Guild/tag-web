import { test } from 'node:test'
import assert from 'node:assert/strict'
import { moderatorLabel, moderatorUrl, moderatorsErrorMessage, needsStaffRecord, withoutModerator } from './moderators.js'

test('the moderator url is built from a positive whole number only', () => {
  assert.equal(moderatorUrl('7'), '/api/moderators/7')
  assert.throws(() => moderatorUrl('abc'))
  assert.throws(() => moderatorUrl(0))
  assert.throws(() => moderatorUrl('../1'))
})

test('errors prefer the API message and otherwise stay plain', () => {
  assert.equal(moderatorsErrorMessage(409, JSON.stringify({ message: 'The last moderator cannot be removed.' })), 'The last moderator cannot be removed.')
  assert.equal(moderatorsErrorMessage(404, ''), 'Your account cannot manage moderators.')
  assert.equal(moderatorsErrorMessage(401, 'x'), 'Please sign in.')
  assert.equal(moderatorsErrorMessage(500, '{}'), 'Something went wrong. Please try again.')
})

test('list helpers', () => {
  const list = [{ userId: 1, username: 'a', preferredName: 'Ann', hasActiveStaffRecord: true }, { userId: 2, hasActiveStaffRecord: false }]
  assert.deepEqual(withoutModerator(list, 1).map((m) => m.userId), [2])
  assert.deepEqual(withoutModerator(null, 1), [])
  assert.equal(needsStaffRecord(list[0]), false)
  assert.equal(needsStaffRecord(list[1]), true)
  assert.equal(needsStaffRecord(undefined), false)
  assert.equal(moderatorLabel(list[0]), 'Ann @a')
  assert.equal(moderatorLabel(list[1]), 'User 2')
})
