import { getApiErrorMessage } from './venue-form.js'
import { formatEventWhen } from './venue-page.js'
import { formatPrice } from './event-ticket-types.js'

// Buying tickets (story #424): choosing tickets on the public event page, the ticket lines of the cart and checking out.
// The rules mirror the API's, which are the ones that count. Free tickets are taken straight away; paid ones are paid for first (story #440).

const text = (value) => String(value ?? '').trim()

export const HOLD_MINUTES = 15

// Whether a tier can be bought right now through the site, and if not, a short reason for the buyer.
export function describeTierForBuyer(type) {
  if (type.remaining <= 0 && type.sold > 0) return { buyable: false, note: 'Sold out' }
  if (type.remaining <= 0) return { buyable: false, note: 'No tickets available' }
  if (!type.onSale) return { buyable: false, note: 'Not on sale right now' }
  return { buyable: true, note: `${type.remaining} left` }
}

// The most one order can hold of a tier: the purchase limit, and never more than what is left.
export function maxQuantityFor(type) {
  return Math.max(0, Math.min(type.maxPerOrder, type.remaining))
}

// Rows for the dates of a recurring event the buyer can choose from: not cancelled and not over.
export function selectableDates(occurrences, now = new Date()) {
  const today = now.toISOString().slice(0, 16)
  return (Array.isArray(occurrences) ? occurrences : [])
    .filter((item) => !item.cancelled && String(item.endTime || item.startTime).slice(0, 16) >= today)
    .map((item) => ({ id: item.id, label: formatEventWhen(item.startTime) || item.startTime }))
}

// What is wrong with the buyer's choice. `selection` is { typeId, quantity, occurrenceId }.
export function validateSelection({ selection, types, dated }) {
  const errors = {}
  const type = types.find((item) => item.id === Number(selection?.typeId))
  if (!type) {
    errors.typeId = 'Choose a ticket.'
    return errors
  }

  if (dated && !selection.occurrenceId) errors.occurrenceId = 'Choose a date.'
  const quantity = Number(text(selection.quantity))
  const max = maxQuantityFor(type)
  if (!Number.isInteger(quantity) || quantity < 1) errors.quantity = 'Choose how many tickets.'
  else if (quantity > max) errors.quantity = max > 0 ? `You can get at most ${max} of these.` : 'There are none left.'
  if (!describeTierForBuyer(type).buyable) errors.typeId = describeTierForBuyer(type).note
  return errors
}

export function buildTicketRequest({ typeId, occurrenceId, quantity }) {
  const body = { eventTicketTypeId: Number(typeId), quantity: Number(quantity) }
  if (occurrenceId) body.occurrenceId = Number(occurrenceId)
  return body
}

// A flat, safe view of the ticket lines in the cart, which the API may send in camelCase or PascalCase.
export function normalizeTicketCart(raw) {
  const list = raw?.lines ?? raw?.Lines
  const read = (source, ...keys) => keys.map((key) => source?.[key]).find((value) => value !== undefined && value !== null)
  return {
    holdExpiresAt: text(read(raw, 'holdExpiresAt', 'HoldExpiresAt')),
    lines: (Array.isArray(list) ? list : [])
      .map((line) => ({
        typeId: Number(read(line, 'eventTicketTypeId', 'EventTicketTypeId')) || null,
        occurrenceId: Number(read(line, 'occurrenceId', 'OccurrenceId')) || null,
        quantity: Number(read(line, 'quantity', 'Quantity')) || 0,
        ticketName: text(read(line, 'ticketName', 'TicketName')),
        priceCents: Number(read(line, 'priceCents', 'PriceCents')) || 0,
        eventTitle: text(read(line, 'eventTitle', 'EventTitle')),
        eventPath: text(read(line, 'eventPath', 'EventPath')),
        venueName: text(read(line, 'venueName', 'VenueName')),
        startTime: text(read(line, 'startTime', 'StartTime')),
        valid: read(line, 'valid', 'Valid') === true,
        problem: text(read(line, 'problem', 'Problem')),
      }))
      .filter((line) => line.typeId !== null),
  }
}

export function ticketCartTotal(lines) {
  return lines.reduce((sum, line) => sum + line.priceCents * line.quantity, 0)
}

export function ticketCartSummary(lines) {
  const count = lines.reduce((sum, line) => sum + line.quantity, 0)
  const total = ticketCartTotal(lines)
  return { count, total, label: `${count} ticket${count === 1 ? '' : 's'} · ${formatPrice(total)}` }
}

// The checkout can start when there are lines and every one is still valid.
export function canCheckout(lines) {
  return lines.length > 0 && lines.every((line) => line.valid)
}

// Time left on the hold as "mm:ss", or '' when there is no hold or it has run out (times are ISO strings).
export function formatCountdown(expiresAt, now = new Date()) {
  const end = Date.parse(text(expiresAt))
  if (!Number.isFinite(end)) return ''
  const seconds = Math.floor((end - now.getTime()) / 1000)
  if (seconds <= 0) return ''
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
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
  if (!response.ok) {
    return {
      ok: false,
      message: response.status === 401 ? 'Sign in to get tickets.' : getApiErrorMessage(body, response.status, action),
      data: null,
    }
  }

  let data = null
  try { data = JSON.parse(body) } catch { /* an empty body */ }
  return { ok: true, message: '', data }
}

export function addTicketToCart({ selection, fetchFn = fetch }) {
  return send({ path: '/api/cart/tickets/add', method: 'POST', payload: buildTicketRequest(selection), action: 'add the tickets', fetchFn })
}

export function removeTicketFromCart({ line, fetchFn = fetch }) {
  return send({ path: '/api/cart/tickets/remove', method: 'DELETE', payload: buildTicketRequest({ ...line, quantity: 1 }), action: 'remove the tickets', fetchFn })
}

export async function loadTicketCart({ fetchFn = fetch } = {}) {
  const result = await send({ path: '/api/cart/tickets', method: 'GET', action: 'load your tickets', fetchFn })
  return result.ok ? { ...result, data: normalizeTicketCart(result.data) } : result
}

export function startTicketCheckout({ fetchFn = fetch } = {}) {
  return send({ path: '/api/cart/checkout/start', method: 'POST', action: 'hold your tickets', fetchFn })
}

export function releaseTicketHold({ fetchFn = fetch } = {}) {
  return send({ path: '/api/cart/checkout/hold', method: 'DELETE', action: 'release your tickets', fetchFn })
}

// The signed-in user is taken from the session on the server (no user id is sent). The server places the order, then emails the
// tickets with their QR codes; the answer says whether the email went out. A paid order sends the id of the payment that was made.
export function placeTicketOrder({ paymentIntentId = '', fetchFn = fetch } = {}) {
  return send({ path: '/api/ticket-orders/place', method: 'POST', payload: paymentIntentId ? { paymentIntentId } : undefined, action: 'get your tickets', fetchFn })
}

// Whether the cart needs paying for, from the prices in the cart lines. (The server works out the real amount itself.)
export function cartNeedsPayment(lines) {
  return ticketCartTotal(lines) > 0
}

// Starts a payment for the held tickets. The server prices the cart; no amount is sent.
export async function startTicketPayment({ fetchFn = fetch } = {}) {
  const result = await send({ path: '/api/cart/tickets/payment', method: 'POST', action: 'start your payment', fetchFn })
  if (!result.ok) return result
  const clientSecret = text(result.data?.clientSecret ?? result.data?.ClientSecret)
  const paymentIntentId = text(result.data?.paymentIntentId ?? result.data?.PaymentIntentId)
  if (!clientSecret || !isPaymentIntentId(paymentIntentId)) return { ok: false, message: 'Could not start your payment.', data: null }
  return { ok: true, message: '', data: { clientSecret, paymentIntentId, amountCents: Number(result.data?.amountCents ?? result.data?.AmountCents) || 0 } }
}

// A Stripe PaymentIntent id looks like pi_ followed by letters, digits and underscores.
export function isPaymentIntentId(value) {
  return /^pi_[A-Za-z0-9_]{5,95}$/.test(text(value))
}
