import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildBusinessRequest,
  changeCountry,
  emptyBusinessForm,
  formFromBusiness,
  maskTaxId,
  ownersFromPeople,
  paymentMethodLabel,
  profileFor,
  structureLabel,
  taxIdRevealUrl,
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

test('payment preferences are optional, trimmed and sent as numbers where needed', () => {
  const empty = buildBusinessRequest(valid())
  assert.equal(empty.payeeName, null)
  assert.equal(empty.paymentRecipientPersonId, null)
  const filled = buildBusinessRequest({ ...valid(), payeeName: ' Band LLC ', payeeType: 'Business', preferredPaymentMethod: 'WIRE', settlementCurrency: 'CAD', paymentRecipientPersonId: '4' })
  assert.deepEqual(
    [filled.payeeName, filled.payeeType, filled.preferredPaymentMethod, filled.settlementCurrency, filled.paymentRecipientPersonId],
    ['Band LLC', 'Business', 'WIRE', 'CAD', 4],
  )
  const form = formFromBusiness({ country: 'US', payeeName: 'X', paymentRecipientPersonId: 4, taxIds: [] })
  assert.equal(form.paymentRecipientPersonId, '4')
  assert.equal(formFromBusiness({ country: 'US', taxIds: [] }).paymentRecipientPersonId, '')
  assert.equal(validateBusinessForm({ ...valid(), payeeName: 'x'.repeat(201) }, profileFor(profiles, 'US')).length, 1)
})

test('payment method labels and the list of owners who can receive payments', () => {
  assert.equal(paymentMethodLabel('WIRE'), 'Wire transfer')
  assert.equal(paymentMethodLabel('NEW_ONE'), 'NEW_ONE')
  const people = [
    { personId: 1, displayName: 'Pat', ownerships: [{}] },
    { personId: 2, displayName: 'Sam', ownerships: [] },
  ]
  assert.deepEqual(ownersFromPeople(people), [{ personId: 1, displayName: 'Pat' }])
  assert.deepEqual(ownersFromPeople(null), [])
})

test('the tax id reveal url is built from numeric ids and encoded parts', () => {
  assert.equal(taxIdRevealUrl('3', { typeCode: 'EIN', region: null }), '/api/Business/3/tax-ids/EIN')
  assert.equal(taxIdRevealUrl(3, { typeCode: 'PROVINCIAL_TAX', region: 'bc' }), '/api/Business/3/tax-ids/PROVINCIAL_TAX?region=bc')
  assert.equal(taxIdRevealUrl(3, { typeCode: 'a/b', region: 'x&y' }), '/api/Business/3/tax-ids/a%2Fb?region=x%26y')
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
