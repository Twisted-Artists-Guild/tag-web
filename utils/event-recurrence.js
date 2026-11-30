import { getApiErrorMessage } from './venue-form.js'

// Recurring events (story #422). The rules mirror the API's, which are the ones that count.

const text = (value) => String(value ?? '').trim()

export const WEEKDAYS = [
  { value: 'Monday', label: 'Mon' },
  { value: 'Tuesday', label: 'Tue' },
  { value: 'Wednesday', label: 'Wed' },
  { value: 'Thursday', label: 'Thu' },
  { value: 'Friday', label: 'Fri' },
  { value: 'Saturday', label: 'Sat' },
  { value: 'Sunday', label: 'Sun' },
]

export const NTH_OPTIONS = [
  { value: '', label: 'Same day each month' },
  { value: '1', label: 'The first' },
  { value: '2', label: 'The second' },
  { value: '3', label: 'The third' },
  { value: '4', label: 'The fourth' },
  { value: '-1', label: 'The last' },
]

export const MAX_OCCURRENCES = 260

const dayName = (startTime) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(text(startTime))
  if (!match) return ''
  return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(Date.UTC(+match[1], +match[2] - 1, +match[3])).getUTCDay()]
}

export function emptyRecurrenceForm(startTime = '') {
  return { frequency: 'Weekly', interval: '1', days: dayName(startTime) ? [dayName(startTime)] : [], nth: '', endMode: 'count', count: '10', until: '' }
}

// A saved rule from the API becomes form values.
export function ruleToForm(rule, startTime = '') {
  if (!rule) return emptyRecurrenceForm(startTime)
  const read = (...keys) => keys.map((key) => rule[key]).find((value) => value !== undefined && value !== null)
  const until = text(read('until', 'Until'))
  const count = read('count', 'Count')
  return {
    frequency: text(read('frequency', 'Frequency')) === 'Monthly' ? 'Monthly' : 'Weekly',
    interval: String(read('interval', 'Interval') ?? 1),
    days: (read('daysOfWeek', 'DaysOfWeek') || []).map(String),
    nth: read('nthWeekday', 'NthWeekday') == null ? '' : String(read('nthWeekday', 'NthWeekday')),
    endMode: until ? 'until' : count ? 'count' : 'year',
    count: String(count ?? 10),
    until: until.slice(0, 10),
  }
}

// What is wrong with the form. startTime is the event's first start (YYYY-MM-DDTHH:mm...).
export function validateRecurrenceForm(form, startTime) {
  const errors = {}
  const interval = Number(text(form?.interval))
  if (!Number.isInteger(interval) || interval < 1 || interval > 12) errors.interval = 'Repeat every 1 to 12 weeks or months.'

  if (form?.frequency === 'Weekly') {
    const first = dayName(startTime)
    if (form.days.length > 0 && first && !form.days.includes(first)) errors.days = `The first date is a ${first}, so ${first} must be one of the days.`
  }

  if (form?.endMode === 'count') {
    const count = Number(text(form.count))
    if (!Number.isInteger(count) || count < 1 || count > MAX_OCCURRENCES) errors.count = `Enter a number from 1 to ${MAX_OCCURRENCES}.`
  } else if (form?.endMode === 'until') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text(form.until))) errors.until = 'Choose the last date.'
    else if (text(startTime).slice(0, 10) && form.until < text(startTime).slice(0, 10)) errors.until = 'The last date can\'t be before the first.'
  }
  return errors
}

export function buildRulePayload(form) {
  const rule = { frequency: form.frequency, interval: Number(text(form.interval)) || 1 }
  if (form.frequency === 'Weekly') rule.daysOfWeek = form.days
  else if (text(form.nth)) rule.nthWeekday = Number(form.nth)
  if (form.endMode === 'count') rule.count = Number(text(form.count))
  if (form.endMode === 'until') rule.until = `${text(form.until)}T00:00:00Z`
  return rule
}

// A plain sentence for the rule, for example "Every Wednesday" or "The third Friday of every month".
export function describeRule(rule, startTime = '') {
  if (!rule) return 'Does not repeat'
  const form = ruleToForm(rule, startTime)
  const every = Number(form.interval) > 1 ? `every ${form.interval} ` : 'every '
  let sentence
  if (form.frequency === 'Weekly') {
    const days = form.days.length > 0 ? form.days : [dayName(startTime)].filter(Boolean)
    const list = days.length > 1 ? `${days.slice(0, -1).join(', ')} and ${days[days.length - 1]}` : days[0] || 'week'
    sentence = Number(form.interval) > 1 ? `Every ${form.interval} weeks on ${list}` : `Every ${list}`
  } else if (form.nth) {
    const nth = NTH_OPTIONS.find((item) => item.value === form.nth)?.label.toLowerCase() || ''
    sentence = `${nth.charAt(0).toUpperCase()}${nth.slice(1)} ${dayName(startTime) || 'day'} of ${every}month`
  } else {
    sentence = `On the same day ${every}month`
  }
  if (form.endMode === 'count') sentence += `, ${form.count} times`
  if (form.endMode === 'until') sentence += `, until ${form.until}`
  return sentence
}

// A flat, safe view of one date from the API, which may use camelCase or PascalCase.
export function normalizeOccurrence(raw) {
  const read = (...keys) => keys.map((key) => raw?.[key]).find((value) => value !== undefined && value !== null)
  const id = Number(read('eventOccurrenceID', 'EventOccurrenceID'))
  return {
    id: Number.isInteger(id) && id > 0 ? id : null,
    startTime: text(read('startTime', 'StartTime')),
    endTime: text(read('endTime', 'EndTime')),
    cancelled: text(read('status', 'Status')) === 'Cancelled',
    modified: read('isModified', 'IsModified') === true,
    capacityOverride: read('capacityOverride', 'CapacityOverride') ?? null,
  }
}

export function normalizeOccurrences(raw) {
  const list = raw?.occurrences ?? raw?.Occurrences
  return {
    rule: raw?.recurrence ?? raw?.Recurrence ?? null,
    canManage: (raw?.canManage ?? raw?.CanManage) === true,
    occurrences: (Array.isArray(list) ? list : []).map(normalizeOccurrence).filter((item) => item.id !== null),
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

const base = (eventId) => `/api/event/${Number(eventId)}`

export async function loadOccurrences({ eventId, fetchFn = fetch }) {
  const result = await send({ path: `${base(eventId)}/occurrences`, method: 'GET', action: 'load the dates', fetchFn })
  return result.ok ? { ...result, data: normalizeOccurrences(result.data) } : result
}

export async function saveRecurrence({ eventId, form, fetchFn = fetch }) {
  const result = await send({ path: `${base(eventId)}/recurrence`, method: 'PUT', payload: buildRulePayload(form), action: 'save the schedule', fetchFn })
  return result.ok ? { ...result, data: normalizeOccurrences(result.data) } : result
}

export function clearRecurrence({ eventId, fetchFn = fetch }) {
  return send({ path: `${base(eventId)}/recurrence`, method: 'DELETE', action: 'stop the schedule', fetchFn })
}

export function cancelOccurrence({ eventId, occurrenceId, fetchFn = fetch }) {
  return send({ path: `${base(eventId)}/occurrences/${Number(occurrenceId)}/cancel`, method: 'POST', action: 'cancel the date', fetchFn })
}

export function updateOccurrence({ eventId, occurrenceId, changes, fetchFn = fetch }) {
  return send({ path: `${base(eventId)}/occurrences/${Number(occurrenceId)}`, method: 'PUT', payload: changes, action: 'change the date', fetchFn })
}
