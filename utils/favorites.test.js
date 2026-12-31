import assert from 'node:assert/strict'
import test from 'node:test'
import {
  favoriteKey,
  favoriteKeysFromList,
  favoriteLabel,
  favoriteRequest,
  favoritesErrorMessage,
  withFavorite,
} from './favorites.js'

test('favoriteKey accepts only known types and positive whole ids', () => {
  assert.equal(favoriteKey('Artist', 5), 'Artist:5')
  assert.equal(favoriteKey('Event', '12'), 'Event:12')
  assert.equal(favoriteKey('Planet', 5), '')
  assert.equal(favoriteKey('Artist', 0), '')
  assert.equal(favoriteKey('Artist', 1.5), '')
  assert.equal(favoriteKey('Artist', undefined), '')
})

test('favoriteKeysFromList ignores malformed rows', () => {
  const keys = favoriteKeysFromList([
    { targetType: 'Artist', targetId: 1 },
    { targetType: 'Venue', targetId: 2 },
    { targetType: 'Nope', targetId: 3 },
    null,
  ])
  assert.deepEqual([...keys].sort(), ['Artist:1', 'Venue:2'])
  assert.equal(favoriteKeysFromList(undefined).size, 0)
})

test('favoriteRequest builds a POST to save and a DELETE to remove, without any user id', () => {
  const save = favoriteRequest('Listing', 9, true)
  assert.equal(save.url, '/api/favorites')
  assert.equal(save.options.method, 'POST')
  assert.deepEqual(JSON.parse(save.options.body), { targetType: 'Listing', targetId: 9 })

  const remove = favoriteRequest('Listing', 9, false)
  assert.equal(remove.url, '/api/favorites/Listing/9')
  assert.equal(remove.options.method, 'DELETE')

  assert.throws(() => favoriteRequest('Planet', 1, true))
})

test('withFavorite returns a changed copy', () => {
  const keys = new Set(['Artist:1'])
  const added = withFavorite(keys, 'Venue:2', true)
  assert.deepEqual([...added].sort(), ['Artist:1', 'Venue:2'])
  assert.equal(keys.size, 1)
  assert.equal(withFavorite(added, 'Artist:1', false).has('Artist:1'), false)
})

test('favoritesErrorMessage prefers the API message', () => {
  assert.equal(favoritesErrorMessage(409, JSON.stringify({ message: 'You can save up to 500 favorites.' })), 'You can save up to 500 favorites.')
  assert.equal(favoritesErrorMessage(401, ''), 'Please sign in to save favorites.')
  assert.equal(favoritesErrorMessage(500, 'oops'), 'Could not update your favorites. Please try again.')
})

test('favoriteLabel names the item for screen readers', () => {
  assert.equal(favoriteLabel('Blue Vase', false), 'Add Blue Vase to favorites')
  assert.equal(favoriteLabel('Blue Vase', true), 'Remove Blue Vase from favorites')
  assert.equal(favoriteLabel('', false), 'Add to favorites')
})
