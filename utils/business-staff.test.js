import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appendPage, staffListUrl } from './business-staff.js'

test('the staff list url only carries what is set and encodes the search', () => {
  assert.equal(staffListUrl(), '/api/Business/all?pageSize=25')
  assert.equal(staffListUrl({ search: ' Band & Co ', after: 40, pageSize: 10 }), '/api/Business/all?search=Band+%26+Co&after=40&pageSize=10')
  assert.equal(staffListUrl({ after: 'x' }), '/api/Business/all?pageSize=25')
})

test('a next page is added without repeating rows', () => {
  const first = [{ businessEntityId: 1 }, { businessEntityId: 2 }]
  assert.deepEqual(appendPage(first, { items: [{ businessEntityId: 2 }, { businessEntityId: 3 }] }).map((b) => b.businessEntityId), [1, 2, 3])
  assert.deepEqual(appendPage(null, null), [])
})
