import { test } from 'node:test'
import assert from 'node:assert/strict'
import { businessLabel, linkUrl, linkableBusinesses, listUrl } from './business-links.js'

test('only businesses that are not linked yet and not dissolved can be linked', () => {
  const mine = [
    { businessEntityID: 1, legalName: 'A', status: 'Active' },
    { businessEntityID: 2, legalName: 'B', status: 'Active' },
    { businessEntityID: 3, legalName: 'C', status: 'Dissolved' },
  ]
  assert.deepEqual(linkableBusinesses(mine, [{ businessEntityId: 1 }]).map((b) => b.businessEntityID), [2])
  assert.deepEqual(linkableBusinesses(mine, []).length, 2)
  assert.deepEqual(linkableBusinesses(null, null), [])
})

test('labels prefer the public name', () => {
  assert.equal(businessLabel({ publicName: 'Band', legalName: 'Band LLC' }), 'Band')
  assert.equal(businessLabel({ legalName: 'Band LLC' }), 'Band LLC')
  assert.equal(businessLabel({ name: 'From list' }), 'From list')
})

test('urls are built from numeric ids and known entity types only', () => {
  assert.equal(linkUrl('artist', '2', 5), '/api/Business/2/artists/5')
  assert.equal(linkUrl('venue', 3, 9), '/api/Business/3/venues/9')
  assert.equal(listUrl('venue', 9), '/api/Business/for-venue/9')
  assert.throws(() => linkUrl('user', 1, 1))
  assert.throws(() => listUrl('../x', 1))
})
