import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  addTicketType,
  buildTicketPayload,
  deleteTicketType,
  emptyTicketForm,
  formatPrice,
  loadTicketTypes,
  normalizeTicketTypes,
  projectCapacity,
  ticketToForm,
  tierAllocation,
  updateTicketType,
  validateTicketForm,
} from './event-ticket-types.js'

const good = (extra = {}) => ({ ...emptyTicketForm(), name: 'VIP', price: '25', quantity: '10', ...extra })
const other = (name, allocation) => ({ name, allocation })

test('a percentage rounds down, and a quantity is as given', () => {
  assert.equal(tierAllocation({ percent: '33' }, 100), 33)
  assert.equal(tierAllocation({ percent: '33' }, 10), 3)
  assert.equal(tierAllocation({ quantity: '40' }, 100), 40)
  assert.equal(tierAllocation({ percent: '50' }, 0), 0)
})

test('the form shows what is left of the capacity, and when it is over', () => {
  const others = [other('GA', 60)]
  assert.deepEqual(projectCapacity({ form: good({ quantity: '30' }), others, capacity: 100 }), { allocated: 90, remaining: 10, over: false })
  assert.equal(projectCapacity({ form: good({ quantity: '41' }), others, capacity: 100 }).over, true)
  assert.equal(projectCapacity({ form: good({ allocation: 'percent', percent: '40' }), others, capacity: 100 }).over, false)
  assert.equal(projectCapacity({ form: good({ quantity: '500' }), others: [], capacity: 0 }).remaining, null)
})

test('a good form has no errors; a template fills the name and description', () => {
  assert.deepEqual(validateTicketForm(good(), { capacity: 100 }), {})
  const form = emptyTicketForm({ name: 'Student', description: 'Discounted entry with a student ID.' })
  assert.equal(form.name, 'Student')
  assert.equal(form.maxPerOrder, '10')
})

test('the name, price, amount, limit and sales times are checked', () => {
  const check = (extra, context = { capacity: 100 }) => validateTicketForm(good(extra), context)
  assert.ok(check({ name: ' ' }).name)
  assert.ok(check({ name: 'x'.repeat(101) }).name)
  assert.ok(check({ name: 'ga' }, { capacity: 100, others: [other('GA', 5)] }).name)
  assert.ok(check({ price: '-1' }).price)
  assert.ok(check({ price: '10001' }).price)
  assert.ok(check({ price: 'free' }).price)
  assert.ok(check({ quantity: '' }).quantity)
  assert.ok(check({ quantity: '2.5' }).quantity)
  assert.ok(check({ allocation: 'percent', percent: '0' }).percent)
  assert.ok(check({ allocation: 'percent', percent: '101' }).percent)
  assert.ok(check({ allocation: 'percent', percent: '10' }, { capacity: 0 }).percent)
  assert.ok(check({ maxPerOrder: '0' }).maxPerOrder)
  assert.ok(check({ maxPerOrder: '101' }).maxPerOrder)
  assert.ok(check({ salesStart: '2026-07-02T10:00', salesEnd: '2026-07-01T10:00' }).salesEnd)
  assert.ok(check({ salesEnd: '2026-07-02T10:00' }, { capacity: 100, eventEnd: '2026-07-01T22:00' }).salesEnd)
  assert.ok(check({ quantity: '150' }).quantity)
  assert.ok(check({ quantity: '60' }, { capacity: 100, others: [other('GA', 60)] }).quantity)
})

test('the form becomes the API body, with prices in cents and cleared times flagged on edit', () => {
  const payload = buildTicketPayload(good({ price: '12.5', salesStart: '2026-07-01T09:00', visibility: 'Hidden' }))
  assert.deepEqual(payload, { name: 'VIP', description: '', priceCents: 1250, maxPerOrder: 10, visibility: 'Hidden', quantity: 10, salesStart: '2026-07-01T09:00:00Z' })

  const edit = buildTicketPayload(good({ allocation: 'percent', percent: '25' }), { editing: true })
  assert.equal(edit.percent, 25)
  assert.equal('quantity' in edit, false)
  assert.equal(edit.clearSalesStart, true)
  assert.equal(edit.clearSalesEnd, true)
  assert.equal('clearSalesStart' in buildTicketPayload(good()), false)
})

test('a tier from the API goes back into the form, in either casing', () => {
  const data = normalizeTicketTypes({
    CanManage: true,
    Capacity: 100,
    Allocated: 55,
    Unallocated: 45,
    TicketTypes: [{ EventTicketTypeID: 3, Name: 'Early Bird', PriceCents: 1000, Percent: 20, Allocation: 20, Sold: 5, Remaining: 15, SalesStart: '2026-07-01T09:00:00Z', MaxPerOrder: 4, Visibility: 'Hidden', OnSale: true }, { Name: 'no id' }],
  })
  assert.equal(data.types.length, 1)
  assert.equal(data.unallocated, 45)
  const form = ticketToForm(data.types[0])
  assert.deepEqual([form.allocation, form.percent, form.price, form.salesStart, form.maxPerOrder, form.visibility], ['percent', '20', '10.00', '2026-07-01T09:00', '4', 'Hidden'])
  assert.deepEqual(normalizeTicketTypes(null), { canManage: false, capacity: 0, allocated: 0, unallocated: null, types: [] })
  assert.equal(formatPrice(0), 'Free')
  assert.equal(formatPrice(1250), '$12.50')
})

test('the calls use the event endpoints, and failures are reported not thrown', async () => {
  const calls = []
  const fetchFn = async (path, init) => { calls.push([init.method, path]); return new Response('{}', { status: 200 }) }
  await addTicketType({ eventId: 9, form: good(), fetchFn })
  await updateTicketType({ eventId: 9, typeId: 2, form: good(), fetchFn })
  await deleteTicketType({ eventId: 9, typeId: 2, fetchFn })
  assert.deepEqual(calls, [['POST', '/api/event/9/ticket-types'], ['PUT', '/api/event/9/ticket-types/2'], ['DELETE', '/api/event/9/ticket-types/2']])

  const refused = await addTicketType({ eventId: 9, form: good(), fetchFn: async () => new Response(JSON.stringify({ message: 'The tiers add up to 120 tickets, but the event\'s capacity is 100.' }), { status: 400 }) })
  assert.equal(refused.ok, false)
  assert.match(refused.message, /capacity is 100/)
  const down = await loadTicketTypes({ eventId: 9, fetchFn: async () => { throw new Error('offline') } })
  assert.match(down.message, /connection/)
})
