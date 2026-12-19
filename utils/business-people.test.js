import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  activeOwnershipTotal,
  buildEmploymentRequest,
  buildOwnershipRequest,
  buildPersonRequest,
  describeEmployment,
  describeOwnership,
  emptyEmploymentForm,
  emptyOwnershipForm,
  emptyPersonForm,
  formFromEmployment,
  formFromOwnership,
  memberLabel,
  memberSearchUrl,
  toggleRole,
  validateEmploymentForm,
  validateOwnershipForm,
  validatePersonForm,
} from './business-people.js'

const today = '2025-06-01'

test('a member needs a user id and an external contact needs a valid name, email and phone', () => {
  assert.equal(validatePersonForm({ ...emptyPersonForm(), kind: 'member', userId: 'x' }).length, 1)
  assert.deepEqual(validatePersonForm({ ...emptyPersonForm(), kind: 'member', userId: '9' }), [])
  assert.equal(validatePersonForm(emptyPersonForm()).length, 1)
  assert.equal(validatePersonForm({ ...emptyPersonForm(), displayName: 'A', email: 'nope', phone: 'abc' }).length, 2)
  assert.deepEqual(buildPersonRequest({ kind: 'member', userId: '9' }), { userId: 9 })
  assert.deepEqual(buildPersonRequest({ ...emptyPersonForm(), displayName: ' Pat ', email: ' ' }), { displayName: 'Pat', email: null, phone: null })
})

test('active ownership percentages are summed and ended ones are ignored', () => {
  const people = [
    { ownerships: [{ ownershipPercent: 60, endDate: null }, { ownershipPercent: 30, endDate: '2024-01-01' }] },
    { ownerships: [{ ownershipPercent: null, endDate: null }, { ownershipPercent: 10, endDate: '2025-06-01' }] },
  ]
  assert.equal(activeOwnershipTotal(people, today), 70)
})

test('ownership needs a role, an effective date and a percentage that fits', () => {
  const form = { ...emptyOwnershipForm(), role: 'Partner', effectiveDate: '2024-01-01', ownershipPercent: '40' }
  assert.deepEqual(validateOwnershipForm(form, 60, today), [])
  assert.equal(validateOwnershipForm(form, 61, today).length, 1)
  assert.deepEqual(validateOwnershipForm({ ...form, endDate: '2024-06-01' }, 99, today), [])
  assert.equal(validateOwnershipForm({ ...form, endDate: '2023-01-01' }, 0, today).length, 1)
  assert.equal(validateOwnershipForm({ ...form, ownershipPercent: '101' }, 0, today).length, 1)
  assert.equal(validateOwnershipForm(emptyOwnershipForm(), 0, today).length, 2)
  assert.equal(buildOwnershipRequest({ ...form, ownershipPercent: '' }).ownershipPercent, null)
  assert.equal(buildOwnershipRequest(form).ownershipPercent, 40)
})

test('employment checks the dates and title and builds a trimmed request', () => {
  assert.deepEqual(validateEmploymentForm(emptyEmploymentForm()), [])
  assert.equal(validateEmploymentForm({ ...emptyEmploymentForm(), hireDate: '2024-02-01', endDate: '2024-01-01' }).length, 1)
  assert.equal(validateEmploymentForm({ ...emptyEmploymentForm(), jobTitle: 'x'.repeat(101) }).length, 1)
  assert.deepEqual(buildEmploymentRequest({ ...emptyEmploymentForm(), jobTitle: ' Booker ' }), { status: 'Active', jobTitle: 'Booker', hireDate: null, endDate: null })
})

test('editing a row does not count its own percentage and forms start from the saved values', () => {
  const people = [{ ownerships: [{ ownershipId: 1, ownershipPercent: 60, endDate: null }, { ownershipId: 2, ownershipPercent: 30, endDate: null }] }]
  assert.equal(activeOwnershipTotal(people, today), 90)
  assert.equal(activeOwnershipTotal(people, today, 1), 30)
  assert.deepEqual(formFromOwnership({ role: 'Partner', ownershipPercent: 40, effectiveDate: '2024-01-01', endDate: null }), {
    role: 'Partner',
    ownershipPercent: '40',
    effectiveDate: '2024-01-01',
    endDate: '',
  })
  assert.equal(formFromOwnership({ role: 'Partner', ownershipPercent: null, effectiveDate: '2024-01-01' }).ownershipPercent, '')
  assert.deepEqual(formFromEmployment({ status: 'Former', jobTitle: null, hireDate: '2020-01-01', endDate: '2021-01-01' }), {
    status: 'Former',
    jobTitle: '',
    hireDate: '2020-01-01',
    endDate: '2021-01-01',
  })
})

test('member search needs enough letters, encodes the term and labels people without emails', () => {
  assert.equal(memberSearchUrl(' a '), null)
  assert.equal(memberSearchUrl('pat & co'), '/api/search/user?q=pat%20%26%20co&limit=10')
  assert.equal(memberLabel({ userID: 9, username: 'pat', firstName: 'Pat', famName: 'Doe', emailOne: 'x@y.z' }), 'Pat Doe @pat')
  assert.equal(memberLabel({ userID: 9, preferredName: 'Patty', username: 'pat' }), 'Patty @pat')
  assert.equal(memberLabel({ userID: 9 }), 'Member 9')
})

test('roles toggle independently and descriptions read well', () => {
  assert.deepEqual(toggleRole(['OFFICER'], 'ADMINISTRATOR', true), ['ADMINISTRATOR', 'OFFICER'])
  assert.deepEqual(toggleRole(['OFFICER', 'ADMINISTRATOR'], 'OFFICER', false), ['ADMINISTRATOR'])
  assert.equal(describeOwnership({ role: 'Partner', ownershipPercent: 40, effectiveDate: '2024-01-01', endDate: null }), 'Partner 40%, since 2024-01-01')
  assert.equal(describeEmployment({ jobTitle: 'Booker', status: 'Active', hireDate: '2024-01-01', endDate: null }), 'Booker, Active, from 2024-01-01')
})
