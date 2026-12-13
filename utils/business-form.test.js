import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildBusinessRequest,
  changeCountry,
  emptyBusinessForm,
  formFromBusiness,
  maskTaxId,
  profileFor,
  structureLabel,
  validateBusinessForm,
} from './business-form.js'

const profiles = [
  {
    country: 'US',
    structures: [{ code: 'LLC', label: 'LLC' }],
    taxIdTypes: [{ code: 'EIN', label: 'EIN', requiresRegion: false }],
  },
  {
    country: 'CA',
    structures: [{ code: 'COOPERATIVE', label: 'Cooperative' }],
    taxIdTypes: [{ code: 'PROVINCIAL_TAX', label: 'Provincial', requiresRegion: true }],
  },
]

const valid = () => ({ ...emptyBusinessForm('US'), legalName: ' Studio LLC ', structureCode: 'LLC' })

test('a complete form has no errors and the request is trimmed', () => {
  assert.deepEqual(validateBusinessForm(valid(), profileFor(profiles, 'US')), [])
  const request = buildBusinessRequest({ ...valid(), dbaName: '  ' })
  assert.equal(request.legalName, 'Studio LLC')
  assert.equal(request.dbaName, null)
})

test('name, country and structure are required', () => {
  const errors = validateBusinessForm({ ...valid(), legalName: ' ', structureCode: '' }, profileFor(profiles, 'US'))
  assert.equal(errors.length, 2)
  assert.deepEqual(validateBusinessForm(valid(), null), ['Choose a supported country.'])
})

test('tax identifiers need a value, a region when the type requires one, and no duplicates', () => {
  const ca = { ...emptyBusinessForm('CA'), legalName: 'Co-op', structureCode: 'COOPERATIVE' }
  const row = { typeCode: 'PROVINCIAL_TAX', region: '', value: '', lastFour: '' }
  const errors = validateBusinessForm({ ...ca, taxIds: [row, row] }, profileFor(profiles, 'CA'))
  assert.equal(errors.length, 5)
  assert.deepEqual(validateBusinessForm({ ...ca, taxIds: [{ ...row, region: 'bc', value: 'PST-1' }] }, profileFor(profiles, 'CA')), [])
})

test('editing keeps stored tax identifiers hidden and a blank value means keep', () => {
  const form = formFromBusiness({ country: 'US', legalName: 'A', structureCode: 'LLC', taxIds: [{ typeCode: 'EIN', region: null, lastFour: '6789' }] })
  assert.equal(form.taxIds[0].value, '')
  assert.deepEqual(validateBusinessForm(form, profileFor(profiles, 'US')), [])
  assert.deepEqual(buildBusinessRequest(form).taxIds, [{ typeCode: 'EIN', region: null, value: null }])
  assert.equal(maskTaxId('6789'), '•••• 6789')
})

test('changing the country clears country specific fields', () => {
  const form = { ...valid(), stateOrProvince: 'GA', taxIds: [{ typeCode: 'EIN', region: '', value: 'x', lastFour: '' }] }
  const changed = changeCountry(form, 'CA')
  assert.equal(changed.structureCode, '')
  assert.equal(changed.taxIds.length, 0)
  assert.equal(changeCountry(form, 'US'), form)
  assert.equal(structureLabel(profiles, 'US', 'LLC'), 'LLC')
  assert.equal(structureLabel(profiles, 'US', 'ZZZ'), 'ZZZ')
})
