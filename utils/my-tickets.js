import { getApiErrorMessage } from './venue-form.js'
import { formatEventWhen } from './venue-page.js'

// "My tickets" (story #425): reading the API's ticket list and showing each ticket. The signed QR code itself is drawn on the
// server (/api/ticket-qr/<id>), so nothing in the browser ever holds the signing key.

const text = (value) => String(value ?? '').trim()

const STATUS_INFO = {
  Active: { label: 'Valid', tone: 'badge-success', hint: 'Show the QR code at the door.' },
  Used: { label: 'Checked in', tone: 'badge-neutral', hint: 'This ticket has been used.' },
  Refunded: { label: 'Refunded', tone: 'badge-warning', hint: 'This ticket was refunded and no longer works.' },
  Cancelled: { label: 'Cancelled', tone: 'badge-error', hint: 'This ticket was cancelled and no longer works.' },
}

export function describeTicketStatus(status) {
  return STATUS_INFO[status] || { label: text(status) || 'Unknown', tone: 'badge-ghost', hint: '' }
}

// A flat, safe view of one ticket from the API, which may use camelCase or PascalCase.
export function normalizeMyTicket(raw) {
  const read = (source, ...keys) => keys.map((key) => source?.[key]).find((value) => value !== undefined && value !== null)
  const id = Number(read(raw, 'eventTicketID', 'EventTicketID'))
  const event = raw?.event ?? raw?.Event
  const status = text(read(raw, 'status', 'Status'))
  return {
    id: Number.isInteger(id) && id > 0 ? id : null,
    identifier: text(read(raw, 'ticketIdentifier', 'TicketIdentifier')),
    status,
    statusInfo: describeTicketStatus(status),
    ticketType: text(read(raw, 'ticketType', 'TicketType')),
    attendeeName: text(read(raw, 'attendeeName', 'AttendeeName')),
    priceCents: Number(read(raw, 'unitPriceCents', 'UnitPriceCents')) || 0,
    eventId: Number(read(event, 'eventId', 'EventId')) || null,
    eventTitle: text(read(event, 'title', 'Title')),
    eventPath: text(read(event, 'path', 'Path')),
    venueName: text(read(event, 'venueName', 'VenueName')),
    imageUrl: text(read(event, 'imageUrl', 'ImageUrl')),
    startTime: text(read(event, 'startTime', 'StartTime')),
    endTime: text(read(event, 'endTime', 'EndTime')),
    qrPayload: text(read(raw, 'qrPayload', 'QrPayload')),
    hasQr: status === 'Active' && Boolean(text(read(raw, 'ticketIdentifier', 'TicketIdentifier'))),
  }
}

export function normalizeMyTickets(raw) {
  const list = raw?.tickets ?? raw?.Tickets
  return {
    qrAvailable: (raw?.qrAvailable ?? raw?.QrAvailable) === true,
    tickets: (Array.isArray(list) ? list : []).map(normalizeMyTicket).filter((ticket) => ticket.id !== null),
  }
}

// Times are wall-clock text (YYYY-MM-DDTHH:mm), the way the site shows them.
const clock = (value) => (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(text(value)) ? text(value).replace(' ', 'T').slice(0, 16) : '')

// Tickets for events that have not finished (soonest first) and the rest (latest first).
export function splitMyTickets(tickets, now = new Date()) {
  const today = now.toISOString().slice(0, 16)
  const upcoming = []
  const past = []
  for (const ticket of Array.isArray(tickets) ? tickets : []) {
    const end = clock(ticket.endTime) || clock(ticket.startTime)
    ;(end && end < today ? past : upcoming).push(ticket)
  }
  upcoming.sort((a, b) => clock(a.startTime).localeCompare(clock(b.startTime)))
  past.sort((a, b) => clock(b.startTime).localeCompare(clock(a.startTime)))
  return { upcoming, past }
}

export function describeTicketWhen(ticket) {
  return formatEventWhen(ticket?.startTime) || 'Date to be announced'
}

export async function loadMyTickets({ fetchFn = fetch } = {}) {
  let response
  try {
    response = await fetchFn('/api/tickets/mine')
  } catch {
    return { ok: false, message: 'Could not load your tickets. Check your connection and try again.', data: null }
  }
  const body = await response.text().catch(() => '')
  if (!response.ok) {
    return { ok: false, message: response.status === 401 ? 'Sign in to see your tickets.' : getApiErrorMessage(body, response.status, 'load your tickets'), data: null }
  }
  try {
    return { ok: true, message: '', data: normalizeMyTickets(JSON.parse(body)) }
  } catch {
    return { ok: false, message: 'Could not read your tickets.', data: null }
  }
}

// One ticket of the signed-in user (the page reminders link to). Someone else's ticket is "not found", never an error that says so.
export async function loadMyTicket({ id, fetchFn = fetch }) {
  const ticketId = Number(id)
  if (!Number.isInteger(ticketId) || ticketId <= 0) return { ok: false, message: 'That ticket was not found.', data: null }
  let response
  try {
    response = await fetchFn(`/api/tickets/mine/${ticketId}`)
  } catch {
    return { ok: false, message: 'Could not load your ticket. Check your connection and try again.', data: null }
  }
  const body = await response.text().catch(() => '')
  if (response.status === 404) return { ok: false, message: 'That ticket was not found.', data: null }
  if (!response.ok) {
    return { ok: false, message: response.status === 401 ? 'Sign in to see your ticket.' : getApiErrorMessage(body, response.status, 'load your ticket'), data: null }
  }
  try {
    const ticket = normalizeMyTicket(JSON.parse(body))
    return ticket.id === null ? { ok: false, message: 'That ticket was not found.', data: null } : { ok: true, message: '', data: ticket }
  } catch {
    return { ok: false, message: 'Could not read your ticket.', data: null }
  }
}
