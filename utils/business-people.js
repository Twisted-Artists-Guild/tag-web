// Owners, employees and roles of a business (story #485). The API enforces every rule; these helpers catch obvious
// mistakes early and build the requests.

const text = (value) => String(value ?? '').trim()

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const PHONE_PATTERN = /^\+?[0-9 ().-]{7,30}$/

export const ROLE_LABELS = {
  ADMINISTRATOR: 'Administrator',
  MANAGER: 'Manager',
  AUTHORIZED_REPRESENTATIVE: 'Authorized representative',
  OFFICER: 'Officer',
  DIRECTOR: 'Director',
  CONTRACTOR: 'Contractor',
  EMPLOYEE: 'Employee',
  BOOKING_MANAGER: 'Booking manager',
  VENUE_MANAGER: 'Venue manager',
  FINANCIAL_MANAGER: 'Financial manager',
  OTHER: 'Other',
}

export const roleLabel = (code) => ROLE_LABELS[code] || code

export const emptyPersonForm = () => ({ kind: 'external', userId: '', displayName: '', email: '', phone: '' })

export function validatePersonForm(form) {
  if (form.kind === 'member') {
    const id = Number(form.userId)
    return Number.isInteger(id) && id > 0 ? [] : ['Enter the member\'s user id.']
  }
  const errors = []
  if (!text(form.displayName)) errors.push('Name is required.')
  if (text(form.displayName).length > 200) errors.push('Name must be 200 characters or fewer.')
  if (text(form.email) && !EMAIL_PATTERN.test(text(form.email))) errors.push('Email is not valid.')
  if (text(form.phone) && !PHONE_PATTERN.test(text(form.phone))) errors.push('Phone number is not valid.')
  return errors
}

export function buildPersonRequest(form) {
  if (form.kind === 'member') return { userId: Number(form.userId) }
  return { displayName: text(form.displayName), email: text(form.email) || null, phone: text(form.phone) || null }
}

export const emptyOwnershipForm = () => ({ role: '', ownershipPercent: '', effectiveDate: '', endDate: '' })

export const isActive = (endDate, today) => !endDate || endDate >= today

// The percentage already held by active owners, so the form can warn before the API refuses.
export function activeOwnershipTotal(people, today) {
  return (people ?? [])
    .flatMap((person) => person.ownerships ?? [])
    .filter((ownership) => isActive(ownership.endDate, today))
    .reduce((sum, ownership) => sum + Number(ownership.ownershipPercent ?? 0), 0)
}

export function validateOwnershipForm(form, otherActiveTotal, today) {
  const errors = []
  if (!form.role) errors.push('Choose an ownership role.')
  if (!form.effectiveDate) errors.push('Effective date is required.')
  if (form.effectiveDate && form.endDate && form.endDate < form.effectiveDate) errors.push('End date cannot be before the effective date.')
  if (text(form.ownershipPercent) !== '') {
    const percent = Number(form.ownershipPercent)
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) errors.push('Ownership percentage must be between 0 and 100.')
    else if (isActive(form.endDate, today) && otherActiveTotal + percent > 100) errors.push('Active ownership percentages cannot add up to more than 100.')
  }
  return errors
}

export function buildOwnershipRequest(form) {
  return {
    role: form.role,
    ownershipPercent: text(form.ownershipPercent) === '' ? null : Number(form.ownershipPercent),
    effectiveDate: form.effectiveDate,
    endDate: form.endDate || null,
  }
}

export const emptyEmploymentForm = () => ({ status: 'Active', jobTitle: '', hireDate: '', endDate: '' })

export function validateEmploymentForm(form) {
  const errors = []
  if (!form.status) errors.push('Choose an employment status.')
  if (text(form.jobTitle).length > 100) errors.push('Job title must be 100 characters or fewer.')
  if (form.hireDate && form.endDate && form.endDate < form.hireDate) errors.push('End date cannot be before the hire date.')
  return errors
}

export function buildEmploymentRequest(form) {
  return {
    status: form.status,
    jobTitle: text(form.jobTitle) || null,
    hireDate: form.hireDate || null,
    endDate: form.endDate || null,
  }
}

// Adds or removes one role code from the set a person holds.
export function toggleRole(roles, code, on) {
  const rest = (roles ?? []).filter((role) => role !== code)
  return on ? [...rest, code].sort() : rest
}

export function describeOwnership(ownership) {
  const share = ownership.ownershipPercent == null ? '' : ` ${ownership.ownershipPercent}%`
  const period = ownership.endDate ? `${ownership.effectiveDate} to ${ownership.endDate}` : `since ${ownership.effectiveDate}`
  return `${ownership.role}${share}, ${period}`
}

export function describeEmployment(employment) {
  const title = employment.jobTitle ? `${employment.jobTitle}, ` : ''
  const period = employment.hireDate ? `, from ${employment.hireDate}${employment.endDate ? ` to ${employment.endDate}` : ''}` : ''
  return `${title}${employment.status}${period}`
}
