import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  addTicketToCart,
  buildTicketRequest,
  canCheckout,
  cartNeedsPayment,
  isPaymentIntentId,
  startTicketPayment,
  describeTierForBuyer,
  formatCountdown,
  loadTicketCart,
  maxQuantityFor,
  normalizeTicketCart,
  placeTicketOrder,
  releaseTicketHold,
  removeTicketFromCart,
  selectableDates,
  startTicketCheckout,
  ticketCartSummary,
  validateSelection,
} from './event-tickets.js'

const tier = (extra = {}) => ({ id: 1, name: 'GA', priceCents: 0, remaining: 8, sold: 2, maxPerOrder: 4, onSale: true, ...extra })

test('a tier says whether it can be bought now, and why not', () => {
  assert.deepEqual(describeTierForBuyer(tier()), { buyable: true, note: '8 left' })
  assert.deepEqual(describeTierForBuyer(tier({ remaining: 0 })), { buyable: false, note: 'Sold out' })
  assert.deepEqual(describeTierForBuyer(tier({ remaining: 0, sold: 0 })), { buyable: false, note: 'No tickets available' })
  assert.equal(describeTierForBuyer(tier({ onSale: false })).buyable, false)
  assert.deepEqual(describeTierForBuyer(tier({ priceCents: 1500 })), { buyable: true, note: '8 left' })
})

test('the most one order can hold is the purchase limit or what is left, whichever is smaller', () => {
  assert.equal(maxQuantityFor(tier()), 4)
  assert.equal(maxQuantityFor(tier({ remaining: 2 })), 2)
  assert.equal(maxQuantityFor(tier({ remaining: 0 })), 0)
})

test('only dates that are not cancelled and not over can be chosen', () => {
  const now = new Date('2026-08-10T12:00:00Z')
  const dates = selectableDates([
    { id: 1, startTime: '2026-08-05T18:00:00Z', endTime: '2026-08-05T20:00:00Z', cancelled: false },
    { id: 2, startTime: '2026-08-12T18:00:00Z', endTime: '2026-08-12T20:00:00Z', cancelled: false },
    { id: 3, startTime: '2026-08-19T18:00:00Z', endTime: '2026-08-19T20:00:00Z', cancelled: true },
  ], now)
  assert.deepEqual(dates.map((item) => item.id), [2])
  assert.match(dates[0].label, /Aug 12, 2026 · 6:00 PM/)
  assert.deepEqual(selectableDates(null), [])
})

test('the choice needs a ticket, a date for a recurring event, and a sensible quantity', () => {
  const types = [tier(), tier({ id: 2, remaining: 0 }), tier({ id: 3, priceCents: 500 })]
  assert.deepEqual(validateSelection({ selection: { typeId: 1, quantity: 2 }, types, dated: false }), {})
  assert.ok(validateSelection({ selection: { typeId: 9, quantity: 1 }, types, dated: false }).typeId)
  assert.ok(validateSelection({ selection: { typeId: 1, quantity: 1 }, types, dated: true }).occurrenceId)
  assert.deepEqual(validateSelection({ selection: { typeId: 1, quantity: 1, occurrenceId: 5 }, types, dated: true }), {})
  assert.ok(validateSelection({ selection: { typeId: 1, quantity: 0 }, types, dated: false }).quantity)
  assert.ok(validateSelection({ selection: { typeId: 1, quantity: 5 }, types, dated: false }).quantity)
  assert.ok(validateSelection({ selection: { typeId: 1, quantity: 1.5 }, types, dated: false }).quantity)
  assert.equal(validateSelection({ selection: { typeId: 2, quantity: 1 }, types, dated: false }).typeId, 'Sold out')
  assert.deepEqual(validateSelection({ selection: { typeId: 3, quantity: 1 }, types, dated: false }), {})
})

test('the request leaves the date out for a one-time event', () => {
  assert.deepEqual(buildTicketRequest({ typeId: '3', quantity: '2' }), { eventTicketTypeId: 3, quantity: 2 })
  assert.deepEqual(buildTicketRequest({ typeId: 3, occurrenceId: '12', quantity: 1 }), { eventTicketTypeId: 3, quantity: 1, occurrenceId: 12 })
})

test('the ticket cart is read in either casing and summed', () => {
  const cart = normalizeTicketCart({
    HoldExpiresAt: '2026-08-10T12:15:00Z',
    Lines: [
      { EventTicketTypeId: 3, OccurrenceId: 12, Quantity: 2, TicketName: 'GA', PriceCents: 0, EventTitle: 'Class', EventPath: 'class', VenueName: 'Hall', StartTime: '2026-08-12T18:00:00Z', Valid: true },
      { EventTicketTypeId: 4, Quantity: 1, Valid: false, Problem: 'GA is sold out.' },
      { Quantity: 9 },
    ],
  })
  assert.equal(cart.lines.length, 2)
  assert.equal(cart.holdExpiresAt, '2026-08-10T12:15:00Z')
  assert.equal(ticketCartSummary(cart.lines).label, '3 tickets · Free')
  assert.equal(ticketCartSummary(cart.lines.slice(0, 1)).label, '2 tickets · Free')
  assert.equal(canCheckout(cart.lines), false)
  assert.equal(canCheckout(cart.lines.slice(0, 1)), true)
  assert.equal(canCheckout([]), false)
  assert.deepEqual(normalizeTicketCart(null), { holdExpiresAt: '', lines: [] })
})

test('the hold countdown shows minutes and seconds, and nothing once it has run out', () => {
  const now = new Date('2026-08-10T12:00:00Z')
  assert.equal(formatCountdown('2026-08-10T12:14:05Z', now), '14:05')
  assert.equal(formatCountdown('2026-08-10T12:00:09Z', now), '00:09')
  assert.equal(formatCountdown('2026-08-10T11:59:00Z', now), '')
  assert.equal(formatCountdown('', now), '')
  assert.equal(formatCountdown('soon', now), '')
})

test('the calls use the cart and order endpoints, with no user id in the body', async () => {
  const calls = []
  const fetchFn = async (path, init) => { calls.push([init.method, path, init.body]); return new Response('{}', { status: 200 }) }
  await addTicketToCart({ selection: { typeId: 3, occurrenceId: 12, quantity: 2 }, fetchFn })
  await removeTicketFromCart({ line: { typeId: 3, occurrenceId: 12 }, fetchFn })
  await startTicketCheckout({ fetchFn })
  await releaseTicketHold({ fetchFn })
  await placeTicketOrder({ fetchFn })
  assert.deepEqual(calls.map((call) => call.slice(0, 2)), [
    ['POST', '/api/cart/tickets/add'],
    ['DELETE', '/api/cart/tickets/remove'],
    ['POST', '/api/cart/checkout/start'],
    ['DELETE', '/api/cart/checkout/hold'],
    ['POST', '/api/ticket-orders/place'],
  ])
  assert.equal(calls[0][2], '{"eventTicketTypeId":3,"quantity":2,"occurrenceId":12}')
  assert.ok(calls.every((call) => !/userId/i.test(String(call[2]))))
})

test('refusals say why, signed-out visitors are told to sign in, and a network failure is not thrown', async () => {
  const refused = await startTicketCheckout({ fetchFn: async () => new Response(JSON.stringify({ message: 'Only 2 General tickets are left.' }), { status: 409 }) })
  assert.equal(refused.ok, false)
  assert.match(refused.message, /Only 2 General/)

  const signedOut = await addTicketToCart({ selection: { typeId: 1, quantity: 1 }, fetchFn: async () => new Response('', { status: 401 }) })
  assert.equal(signedOut.message, 'Sign in to get tickets.')

  const down = await loadTicketCart({ fetchFn: async () => { throw new Error('offline') } })
  assert.equal(down.ok, false)
  assert.match(down.message, /connection/)
})

test('paid carts are paid for first, with the server starting the payment and no amount sent', async () => {
  assert.equal(cartNeedsPayment([{ priceCents: 0, quantity: 2 }]), false)
  assert.equal(cartNeedsPayment([{ priceCents: 1500, quantity: 1 }]), true)
  assert.equal(isPaymentIntentId('pi_3Abc123_xyz'), true)
  assert.equal(isPaymentIntentId('pi_'), false)
  assert.equal(isPaymentIntentId('cs_test_123456'), false)

  let sent
  const started = await startTicketPayment({
    fetchFn: async (path, init) => {
      sent = { path, init }
      return new Response(JSON.stringify({ PaymentIntentId: 'pi_3Abc123', ClientSecret: 'pi_3Abc123_secret_x', AmountCents: 5000 }), { status: 200 })
    },
  })
  assert.equal(sent.path, '/api/cart/tickets/payment')
  assert.equal(sent.init.body, undefined)
  assert.deepEqual(started.data, { clientSecret: 'pi_3Abc123_secret_x', paymentIntentId: 'pi_3Abc123', amountCents: 5000 })

  const bad = await startTicketPayment({ fetchFn: async () => new Response(JSON.stringify({ PaymentIntentId: 'nope', ClientSecret: 'x' }), { status: 200 }) })
  assert.equal(bad.ok, false)

  let body
  await placeTicketOrder({ paymentIntentId: 'pi_3Abc123', fetchFn: async (_path, init) => { body = init.body; return new Response('{}', { status: 200 }) } })
  assert.deepEqual(JSON.parse(body), { paymentIntentId: 'pi_3Abc123' })
})
