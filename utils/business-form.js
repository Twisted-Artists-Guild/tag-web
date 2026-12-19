// Business entity form helpers (story #484). The API validates country, structure and tax identifier formats; these
// helpers only shape the form, catch obvious mistakes early and build the request.

const text = (value) => String(value ?? '').trim()

export const NAME_MAX_LENGTH = 200
export const BUSINESS_STATUSES = ['Active', 'Inactive', 'Dissolved', 'Suspended', 'Other']

export function emptyBusinessForm(country = 'US') {
  return {
    legalName: '',
    publicName: '',
    dbaName: '',
    country,
    stateOrProvince: '',
    structureCode: '',
    taxClassification: '',
    registrationNumber: '',
    formationDate: '',
    status: 'Active',
    taxIds: [],
    payeeName: '',
    payeeType: '',
    preferredPaymentMethod: '',
    settlementCurrency: '',
    paymentRecipientPersonId: '',
  }
}

export function profileFor(profiles, country) {
  return (Array.isArray(profiles) ? profiles : []).find((profile) => profile.country === country) || null
}

// Tax identifiers keep the stored value hidden: a blank value on an existing row means "keep it".
export function formFromBusiness(business) {
  return {
    ...emptyBusinessForm(business?.country),
    legalName: business?.legalName ?? '',
    publicName: business?.publicName ?? '',
    dbaName: business?.dbaName ?? '',
    stateOrProvince: business?.stateOrProvince ?? '',
    structureCode: business?.structureCode ?? '',
    taxClassification: business?.taxClassification ?? '',
    registrationNumber: business?.registrationNumber ?? '',
    formationDate: business?.formationDate ?? '',
    status: business?.status ?? 'Active',
    payeeName: business?.payeeName ?? '',
    payeeType: business?.payeeType ?? '',
    preferredPaymentMethod: business?.preferredPaymentMethod ?? '',
    settlementCurrency: business?.settlementCurrency ?? '',
    paymentRecipientPersonId: business?.paymentRecipientPersonId == null ? '' : String(business.paymentRecipientPersonId),
    taxIds: (business?.taxIds ?? []).map((taxId) => ({
      typeCode: taxId.typeCode,
      region: taxId.region ?? '',
      value: '',
      lastFour: taxId.lastFour,
    })),
  }
}

export function maskTaxId(lastFour) {
  return lastFour ? `•••• ${lastFour}` : ''
}

// Changing the country clears everything that only makes sense inside the old one.
export function changeCountry(form, country) {
  if (form.country === country) return form
  return { ...form, country, structureCode: '', stateOrProvince: '', taxIds: [] }
}

export function validateBusinessForm(form, profile) {
  const errors = []
  const legalName = text(form.legalName)
  if (!legalName) errors.push('Legal name is required.')
  if (legalName.length > NAME_MAX_LENGTH) errors.push(`Legal name must be ${NAME_MAX_LENGTH} characters or fewer.`)
  if (text(form.publicName).length > NAME_MAX_LENGTH) errors.push(`Public name must be ${NAME_MAX_LENGTH} characters or fewer.`)
  if (text(form.dbaName).length > NAME_MAX_LENGTH) errors.push(`DBA name must be ${NAME_MAX_LENGTH} characters or fewer.`)
  if (text(form.payeeName).length > NAME_MAX_LENGTH) errors.push(`Payee name must be ${NAME_MAX_LENGTH} characters or fewer.`)
  if (!profile) errors.push('Choose a supported country.')
  else if (!profile.structures.some((structure) => structure.code === form.structureCode)) errors.push('Choose a business structure.')

  const seen = new Set()
  for (const taxId of form.taxIds) {
    const type = profile?.taxIdTypes.find((item) => item.code === taxId.typeCode)
    if (!type) {
      errors.push('Choose a tax identifier type.')
      continue
    }
    const key = `${taxId.typeCode}|${text(taxId.region).toUpperCase()}`
    if (seen.has(key)) errors.push(`${type.label} is listed more than once.`)
    seen.add(key)
    if (type.requiresRegion && !text(taxId.region)) errors.push(`${type.label} needs a province or state.`)
    if (!text(taxId.value) && !taxId.lastFour) errors.push(`${type.label} needs a value.`)
  }
  return errors
}

export function buildBusinessRequest(form) {
  const optional = (value) => text(value) || null
  return {
    legalName: text(form.legalName),
    publicName: optional(form.publicName),
    dbaName: optional(form.dbaName),
    country: form.country,
    stateOrProvince: optional(form.stateOrProvince),
    structureCode: form.structureCode,
    taxClassification: optional(form.taxClassification),
    registrationNumber: optional(form.registrationNumber),
    formationDate: optional(form.formationDate),
    status: form.status,
    payeeName: optional(form.payeeName),
    payeeType: optional(form.payeeType),
    preferredPaymentMethod: optional(form.preferredPaymentMethod),
    settlementCurrency: optional(form.settlementCurrency),
    paymentRecipientPersonId: optional(form.paymentRecipientPersonId) ? Number(form.paymentRecipientPersonId) : null,
    taxIds: form.taxIds.map((taxId) => ({
      typeCode: taxId.typeCode,
      region: optional(taxId.region),
      value: optional(taxId.value),
    })),
  }
}

const PAYMENT_METHOD_LABELS = { BANK_TRANSFER: 'Bank transfer (ACH/EFT)', CHECK: 'Check', WIRE: 'Wire transfer', PAYPAL: 'PayPal', OTHER: 'Other' }

export const paymentMethodLabel = (code) => PAYMENT_METHOD_LABELS[code] || code

// Where a manager can read one saved tax identifier in full. The API audits every request.
export function taxIdRevealUrl(businessId, taxId) {
  const region = text(taxId?.region)
  return `/api/Business/${Number(businessId)}/tax-ids/${encodeURIComponent(taxId?.typeCode ?? '')}${region ? `?region=${encodeURIComponent(region)}` : ''}`
}

// The people who can be designated to receive payments: those with at least one ownership.
export function ownersFromPeople(people) {
  return (Array.isArray(people) ? people : [])
    .filter((person) => (person.ownerships ?? []).length > 0)
    .map((person) => ({ personId: person.personId, displayName: person.displayName }))
}

export function structureLabel(profiles, country, code) {
  return profileFor(profiles, country)?.structures.find((structure) => structure.code === code)?.label || code
}
