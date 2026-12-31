import { getApiErrorMessage } from './venue-form.js'

// Event notifications (story #427): tickets bought, an event published, changed or cancelled, and the reminders before it
// starts. The API makes them; this reads them, and decides which links are safe to show.

const text = (value) => String(value ?? '').trim()

// Only links inside this site, or a map search, are ever shown as links. Anything else in a notification is plain text.
export function safeInternalPath(value) {
  const path = text(value)
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\') || /[\u0000-\u001f]/.test(path)) return ''
  return path
}

export function safeDirectionsUrl(value) {
  const url = text(value)
  return url.startsWith('https://www.google.com/maps/search/?api=1&query=') && !/\s/.test(url) ? url : ''
}

const KIND_LABELS = {
  TicketPurchased: 'Tickets',
  EventPublished: 'Event published',
  EventUpdated: 'Event updated',
  EventCancelled: 'Cancelled',
  Reminder24h: 'Reminder',
  Reminder2h: 'Reminder',
  Reminder30m: 'Reminder',
  ContentReportNew: 'Moderation',
  ContentReportHandled: 'Moderation',
  ContentReportReviewed: 'Report update',
  FriendRequestReceived: 'Friends',
  FriendRequestAccepted: 'Friends',
}

export function kindLabel(kind) {
  return KIND_LABELS[text(kind)] || 'Event'
}

// A flat, safe view of one notification from the API, which may use camelCase or PascalCase.
export function normalizeEventNotification(raw) {
  const read = (...keys) => keys.map((key) => raw?.[key]).find((value) => value !== undefined && value !== null)
  const id = Number(read('userNotificationID', 'UserNotificationID'))
  return {
    id: Number.isInteger(id) && id > 0 ? id : null,
    kind: text(read('kind', 'Kind')),
    label: kindLabel(read('kind', 'Kind')),
    title: text(read('title', 'Title')),
    body: text(read('body', 'Body')),
    href: safeInternalPath(read('url', 'Url')),
    directionsUrl: safeDirectionsUrl(read('directionsUrl', 'DirectionsUrl')),
    pinned: read('pinned', 'Pinned') === true,
    highPriority: read('highPriority', 'HighPriority') === true,
    read: read('read', 'Read') === true,
    createdAt: text(read('createdAt', 'CreatedAt')),
    eventId: Number(read('eventID', 'EventID')) || null,
  }
}

export function normalizeEventNotifications(raw) {
  const list = raw?.items ?? raw?.Items
  return {
    unreadCount: Number(raw?.unreadCount ?? raw?.UnreadCount) || 0,
    items: (Array.isArray(list) ? list : []).map(normalizeEventNotification).filter((item) => item.id !== null && item.title),
  }
}

// ---- API calls. Each returns { ok, message, data }, and never throws.

async function send({ path, method, action, fetchFn }) {
  let response
  try {
    response = await fetchFn(path, { method })
  } catch {
    return { ok: false, message: `Could not ${action}. Check your connection and try again.`, data: null }
  }
  const body = await response.text().catch(() => '')
  if (!response.ok) return { ok: false, message: response.status === 401 ? 'Sign in to see your notifications.' : getApiErrorMessage(body, response.status, action), data: null }
  try {
    return { ok: true, message: '', data: body ? JSON.parse(body) : null }
  } catch {
    return { ok: true, message: '', data: null }
  }
}

export async function loadEventNotifications({ limit = 20, fetchFn = fetch } = {}) {
  const result = await send({ path: `/api/notifications?limit=${Math.min(Math.max(Number(limit) || 20, 1), 50)}`, method: 'GET', action: 'load your notifications', fetchFn })
  return result.ok ? { ...result, data: normalizeEventNotifications(result.data) } : result
}

export function markAllEventNotificationsRead({ fetchFn = fetch } = {}) {
  return send({ path: '/api/notifications/read-all', method: 'POST', action: 'mark your notifications read', fetchFn })
}

export function markEventNotificationRead({ id, fetchFn = fetch }) {
  return send({ path: `/api/notifications/${Number(id)}/read`, method: 'POST', action: 'mark the notification read', fetchFn })
}
