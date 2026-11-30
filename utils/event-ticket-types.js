import { getApiErrorMessage } from './venue-form.js'

// Ticket types and capacity planning (story #423). The rules mirror the API's, which are the ones that count.

const text = (value) => String(value ?? '').trim()

export const MAX_PER_ORDER_LIMIT = 100
export const DEFAULT_MAX_PER_ORDER = 10
export const MAX_PRICE_DOLLARS = 10000
export const MAX_NAME_LENGTH = 100
export const MAX_DESCRIPTION_LENGTH = 1000

export const TICKET_TEMPLATES = [
  { name: 'General Admission', description: 'Standard entry.' },
  { name: 'VIP', description: 'Premium entry with extra perks.' },
  { name: 'Early Bird', description: 'A discount for buying early.' },
  { name: 'Student', description: 'Discounted entry with a student ID.' },
  { name: 'Member Exclusive', description: 'For Guild members.' },
  { name: 'Weekend Pass', description: 'Entry for the whole weekend.' },
  { name: 'Donation', description: 'Give what you can.' },
]

const clock = (value) => (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(text(value)) ? text(value).replace(' ', 'T').slice(0, 16) : '')

export function emptyTicketForm(template) {
  return {
    name: template?.name ?? '',
    description: template?.description ?? '',
    price: '',
    allocation: 'quantity',
    quantity: '',
    percent: '',
    salesStart: '',
    salesEnd: '',
    maxPerOrder: String(DEFAULT_MAX_PER_ORDER),
    visibility: 'Public',
  }
}

export function ticketToForm(type) {
  return {
    name: type.name,
    description: type.description,
    price: type.priceCents ? (type.priceCents / 100).toFixed(2) : '',
    allocation: type.percent != null ? 'percent' : 'quantity',
    quantity: type.quantity != null ? String(type.quantity) : '',
    percent: type.percent != null ? String(type.percent) : '',
    salesStart: clock(type.salesStart),
    salesEnd: clock(type.salesEnd),
    maxPerOrder: String(type.maxPerOrder),
    visibility: type.visibility,
  }
}

// How many tickets a tier gets. A percentage rounds down, like the API.
export function tierAllocation({ quantity, percent }, capacity) {
  if (quantity != null && quantity !== '') return Number(quantity)
  return Math.floor((Number(capacity) || 0) * (Number(percent) || 0) / 100)
}

// What the form is about to hand out compared with the event's capacity. `others` are the event's other tiers (normalized).
export function projectCapacity({ form, others, capacity }) {
  const current = form.allocation === 'percent' ? { percent: form.percent } : { quantity: form.quantity }
  const allocated = others.reduce((sum, type) => sum + type.allocation, 0) + tierAllocation(current, capacity)
  return { allocated, remaining: capacity > 0 ? capacity - allocated : null, over: capacity > 0 && allocated > capacity }
}

const wholeNumber = (value, min, max) => {
  const raw = text(value)
  if (!raw) return null
  const number = Number(raw)
  return Number.isInteger(number) && number >= min && number <= max ? number : NaN
}

// What is wrong with the form. `others` are the event's other tiers; `eventEnd` is the event's end (YYYY-MM-DDTHH:mm).
export function validateTicketForm(form, { others = [], capacity = 0, eventEnd = '' } = {}) {
  const errors = {}
  const name = text(form?.name)
  if (!name) errors.name = 'Enter a name.'
  else if (name.length > MAX_NAME_LENGTH) errors.name = `The name can be at most ${MAX_NAME_LENGTH} characters.`
  else if (others.some((type) => type.name.toLowerCase() === name.toLowerCase())) errors.name = 'This event already has a ticket type with that name.'

  if (text(form?.description).length > MAX_DESCRIPTION_LENGTH) errors.description = `The description can be at most ${MAX_DESCRIPTION_LENGTH} characters.`

  const price = text(form?.price)
  if (price && !(Number.isFinite(Number(price)) && Number(price) >= 0 && Number(price) <= MAX_PRICE_DOLLARS)) errors.price = `The price must be between $0 and $${MAX_PRICE_DOLLARS.toLocaleString('en-US')}.`

  if (form?.allocation === 'percent') {
    const percent = wholeNumber(form.percent, 1, 100)
    if (percent === null || Number.isNaN(percent)) errors.percent = 'Enter a whole percentage from 1 to 100.'
    else if (!(capacity > 0)) errors.percent = 'Set the event\'s capacity first, or use a number of tickets.'
  } else {
    const quantity = wholeNumber(form?.quantity, 0, 1000000)
    if (quantity === null || Number.isNaN(quantity)) errors.quantity = 'Enter a whole number of tickets.'
  }

  const limit = wholeNumber(form?.maxPerOrder, 1, MAX_PER_ORDER_LIMIT)
  if (limit === null || Number.isNaN(limit)) errors.maxPerOrder = `Enter a whole number from 1 to ${MAX_PER_ORDER_LIMIT}.`

  const start = clock(form?.salesStart)
  const end = clock(form?.salesEnd)
  if (text(form?.salesStart) && !start) errors.salesStart = 'Choose a valid time.'
  if (text(form?.salesEnd) && !end) errors.salesEnd = 'Choose a valid time.'
  if (start && end && end <= start) errors.salesEnd = 'Sales must end after they start.'
  else if (end && eventEnd && end > eventEnd) errors.salesEnd = 'Sales must end before the event ends.'

  if (!errors.quantity && !errors.percent && !errors.name && projectCapacity({ form, others, capacity }).over) {
    errors[form.allocation === 'percent' ? 'percent' : 'quantity'] = `That is more than the ${capacity} the event has room for.`
  }
  return errors
}

const fromInput = (value) => `${clock(value)}:00Z`

// The body for create and update. Cleared sales times are sent as clear flags so an edit can remove them.
export function buildTicketPayload(form, { editing = false } = {}) {
  const payload = {
    name: text(form.name),
    description: text(form.description),
    priceCents: Math.round((Number(text(form.price)) || 0) * 100),
    maxPerOrder: Number(text(form.maxPerOrder)) || DEFAULT_MAX_PER_ORDER,
    visibility: form.visibility === 'Hidden' ? 'Hidden' : 'Public',
  }
  if (form.allocation === 'percent') payload.percent = Number(text(form.percent))
  else payload.quantity = Number(text(form.quantity)) || 0

  if (clock(form.salesStart)) payload.salesStart = fromInput(form.salesStart)
  else if (editing) payload.clearSalesStart = true
  if (clock(form.salesEnd)) payload.salesEnd = fromInput(form.salesEnd)
  else if (editing) payload.clearSalesEnd = true
  return payload
}

export function formatPrice(priceCents) {
  return priceCents > 0 ? `$${(priceCents / 100).toFixed(2)}` : 'Free'
}

// A flat, safe view of one tier from the API, which may use camelCase or PascalCase.
export function normalizeTicketType(raw) {
  const read = (...keys) => keys.map((key) => raw?.[key]).find((value) => value !== undefined && value !== null)
  const id = Number(read('eventTicketTypeID', 'EventTicketTypeID'))
  return {
    id: Number.isInteger(id) && id > 0 ? id : null,
    name: text(read('name', 'Name')),
    description: text(read('description', 'Description')),
    priceCents: Number(read('priceCents', 'PriceCents')) || 0,
    quantity: read('quantity', 'Quantity') ?? null,
    percent: read('percent', 'Percent') ?? null,
    allocation: Number(read('allocation', 'Allocation')) || 0,
    sold: Number(read('sold', 'Sold')) || 0,
    remaining: Number(read('remaining', 'Remaining')) || 0,
    salesStart: text(read('salesStart', 'SalesStart')),
    salesEnd: text(read('salesEnd', 'SalesEnd')),
    maxPerOrder: Number(read('maxPerOrder', 'MaxPerOrder')) || DEFAULT_MAX_PER_ORDER,
    visibility: text(read('visibility', 'Visibility')) === 'Hidden' ? 'Hidden' : 'Public',
    onSale: read('onSale', 'OnSale') === true,
  }
}

export function normalizeTicketTypes(raw) {
  const list = raw?.ticketTypes ?? raw?.TicketTypes
  const unallocated = raw?.unallocated ?? raw?.Unallocated
  return {
    canManage: (raw?.canManage ?? raw?.CanManage) === true,
    capacity: Number(raw?.capacity ?? raw?.Capacity) || 0,
    allocated: Number(raw?.allocated ?? raw?.Allocated) || 0,
    unallocated: unallocated == null ? null : Number(unallocated),
    types: (Array.isArray(list) ? list : []).map(normalizeTicketType).filter((type) => type.id !== null),
  }
}

// ---- API calls. Each returns { ok, message, data }, and never throws.

async function send({ path, method, payload, action, fetchFn }) {
  let response
  try {
    response = await fetchFn(path, {
      method,
      headers: payload ? { 'Content-Type': 'application/json' } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
    })
  } catch {
    return { ok: false, message: `Could not ${action}. Check your connection and try again.`, data: null }
  }

  const body = await response.text().catch(() => '')
  if (!response.ok) return { ok: false, message: getApiErrorMessage(body, response.status, action), data: null }

  let data = null
  try { data = JSON.parse(body) } catch { /* an empty body */ }
  return { ok: true, message: '', data }
}

const base = (eventId) => `/api/event/${Number(eventId)}/ticket-types`

export async function loadTicketTypes({ eventId, fetchFn = fetch }) {
  const result = await send({ path: base(eventId), method: 'GET', action: 'load the tickets', fetchFn })
  return result.ok ? { ...result, data: normalizeTicketTypes(result.data) } : result
}

export function addTicketType({ eventId, form, fetchFn = fetch }) {
  return send({ path: base(eventId), method: 'POST', payload: buildTicketPayload(form), action: 'add the ticket type', fetchFn })
}

export function updateTicketType({ eventId, typeId, form, fetchFn = fetch }) {
  return send({ path: `${base(eventId)}/${Number(typeId)}`, method: 'PUT', payload: buildTicketPayload(form, { editing: true }), action: 'save the ticket type', fetchFn })
}

export function deleteTicketType({ eventId, typeId, fetchFn = fetch }) {
  return send({ path: `${base(eventId)}/${Number(typeId)}`, method: 'DELETE', action: 'delete the ticket type', fetchFn })
}
