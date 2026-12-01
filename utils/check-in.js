import { getApiErrorMessage } from './venue-form.js'
import { formatEventWhen } from './venue-page.js'

// Checking tickets in at the door (story #426): reading the API's answer to a scan, and what the scanner shows. The signed code
// is only ever checked by the API; nothing here decides whether a ticket is good.

const text = (value) => String(value ?? '').trim()

// Every answer the API can give to a scan, and how to show it. `tone` picks the colour; `admit` is true only for a welcome.
const RESULTS = {
  Admitted: { tone: 'success', title: 'Welcome in', admit: true },
  AlreadyUsed: { tone: 'warning', title: 'Already used', admit: false },
  TooEarly: { tone: 'warning', title: 'Too early', admit: false },
  WrongDate: { tone: 'warning', title: 'Wrong date', admit: false },
  Ended: { tone: 'error', title: 'Event ended', admit: false },
  NotActive: { tone: 'error', title: 'Ticket not valid', admit: false },
  EventNotActive: { tone: 'error', title: 'Event not on', admit: false },
  WrongEvent: { tone: 'error', title: 'Wrong event', admit: false },
  NotFound: { tone: 'error', title: 'No such ticket', admit: false },
  Invalid: { tone: 'error', title: 'Not a Guild ticket', admit: false },
}

export const CODE_COOLDOWN_MS = 3000
export const MAX_CODE_LENGTH = 400

// A flat, safe view of the API's answer, which may use camelCase or PascalCase.
export function normalizeScan(raw) {
  const read = (source, ...keys) => keys.map((key) => source?.[key]).find((value) => value !== undefined && value !== null)
  const ticket = raw?.ticket ?? raw?.Ticket
  const result = text(read(raw, 'result', 'Result'))
  const info = RESULTS[result] || { tone: 'error', title: 'Could not check', admit: false }
  return {
    result,
    tone: info.tone,
    title: info.title,
    admitted: info.admit && read(raw, 'admitted', 'Admitted') === true,
    message: text(read(raw, 'message', 'Message')),
    checkedInAt: text(read(raw, 'checkedInAt', 'CheckedInAt')),
    checkedInBy: text(read(raw, 'checkedInBy', 'CheckedInBy')),
    opensAt: text(read(raw, 'opensAtUtc', 'OpensAtUtc')),
    ticket: ticket
      ? {
          id: Number(read(ticket, 'eventTicketID', 'EventTicketID')) || null,
          identifier: text(read(ticket, 'ticketIdentifier', 'TicketIdentifier')),
          type: text(read(ticket, 'ticketType', 'TicketType')),
          attendee: text(read(ticket, 'attendeeName', 'AttendeeName')),
          startTime: text(read(ticket, 'startTime', 'StartTime')),
        }
      : null,
  }
}

const clockTime = (iso, locale) => {
  const date = new Date(text(iso))
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' })
}

// The lines the scanner shows under the big title. Times of real moments are shown in the scanning device's own clock.
export function describeScan(scan, locale = 'en-US') {
  const lines = []
  if (scan.ticket) {
    const who = [scan.ticket.attendee, scan.ticket.type].filter(Boolean).join(' · ')
    if (who) lines.push(who)
    const when = formatEventWhen(scan.ticket.startTime)
    if (when) lines.push(when)
  }
  if (scan.result === 'AlreadyUsed' && scan.checkedInAt) {
    const at = clockTime(scan.checkedInAt, locale)
    lines.push(`Checked in${at ? ` at ${at}` : ''}${scan.checkedInBy ? ` by ${scan.checkedInBy}` : ''}`)
  }
  if (scan.result === 'TooEarly' && scan.opensAt) {
    const at = clockTime(scan.opensAt, locale)
    if (at) lines.push(`Check-in opens at ${at}`)
  }
  return { tone: scan.tone, title: scan.title, message: scan.message, lines }
}

export function normalizeSummary(raw) {
  const read = (source, ...keys) => keys.map((key) => source?.[key]).find((value) => value !== undefined && value !== null)
  const recent = read(raw, 'recent', 'Recent')
  return {
    total: Number(read(raw, 'total', 'Total')) || 0,
    checkedIn: Number(read(raw, 'checkedIn', 'CheckedIn')) || 0,
    recent: (Array.isArray(recent) ? recent : []).map((item) => ({
      id: Number(read(item, 'eventCheckInID', 'EventCheckInID')) || null,
      at: text(read(item, 'scannedAt', 'ScannedAt')),
      attendee: text(read(item, 'attendeeName', 'AttendeeName')),
      type: text(read(item, 'ticketType', 'TicketType')),
    })),
  }
}

export function summaryLabel(summary) {
  return `${summary.checkedIn} of ${summary.total} checked in`
}

// Whether a role (from the event's `myRole`) may check tickets in. The API checks it again on every scan.
const CHECK_IN_ROLES = new Set(['CheckIn', 'Staff', 'Admin', 'Owner'])
export function canCheckInWithRole(role) {
  return CHECK_IN_ROLES.has(text(role))
}

// Stops one code from being sent over and over while the camera keeps seeing it, and sends only one scan at a time.
export function createScanGate({ cooldownMs = CODE_COOLDOWN_MS } = {}) {
  let lastCode = ''
  let lastAt = -Infinity
  let busy = false
  return {
    // True when this code should be sent now. Call done() once the answer is back.
    start(code, nowMs = Date.now()) {
      const value = text(code)
      if (!value || value.length > MAX_CODE_LENGTH || busy) return false
      if (value === lastCode && nowMs - lastAt < cooldownMs) return false
      busy = true
      lastCode = value
      lastAt = nowMs
      return true
    },
    done() {
      busy = false
    },
  }
}

// A short, plain description of the scanning device for the record, for example "Mobile Chrome on Android".
export function deviceLabel(userAgent = '') {
  const ua = String(userAgent)
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  const system = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'unknown device'
  return `${/Mobile/.test(ua) ? 'Mobile ' : ''}${browser} on ${system}`
}

export function buildScanRequest({ code, occurrenceId, deviceInfo }) {
  const body = { code: text(code) }
  if (occurrenceId) body.occurrenceId = Number(occurrenceId)
  if (text(deviceInfo)) body.deviceInfo = text(deviceInfo).slice(0, 200)
  return body
}

// ---- API calls. Each returns { ok, message, data }, and never throws.

const FAILURES = {
  401: 'Sign in to check tickets in.',
  403: 'You are not allowed to check tickets in for this event.',
  404: 'This event was not found, or you are not part of it.',
  503: 'Ticket scanning is not set up on the server yet.',
}

async function send({ path, method, payload, action, fetchFn }) {
  let response
  try {
    response = await fetchFn(path, {
      method,
      headers: payload ? { 'Content-Type': 'application/json' } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
    })
  } catch {
    return { ok: false, message: `Could not ${action}. Check the connection and try again.`, data: null }
  }
  const body = await response.text().catch(() => '')
  if (!response.ok) return { ok: false, message: FAILURES[response.status] || getApiErrorMessage(body, response.status, action), data: null }
  try {
    return { ok: true, message: '', data: JSON.parse(body) }
  } catch {
    return { ok: false, message: `Could not ${action}.`, data: null }
  }
}

export async function submitScan({ eventId, code, occurrenceId, deviceInfo, fetchFn = fetch }) {
  const result = await send({ path: `/api/event/${Number(eventId)}/check-ins`, method: 'POST', payload: buildScanRequest({ code, occurrenceId, deviceInfo }), action: 'check the ticket', fetchFn })
  return result.ok ? { ...result, data: normalizeScan(result.data) } : result
}

export async function loadCheckInSummary({ eventId, occurrenceId, fetchFn = fetch }) {
  const query = occurrenceId ? `?occurrenceId=${Number(occurrenceId)}` : ''
  const result = await send({ path: `/api/event/${Number(eventId)}/check-ins/summary${query}`, method: 'GET', action: 'load the check-in count', fetchFn })
  return result.ok ? { ...result, data: normalizeSummary(result.data) } : result
}
