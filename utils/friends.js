// Friends (feature #265): how the signed-in member is connected to one other member, and the actions that change it.
// The API takes the member from the sign-in, so only the OTHER member's id is ever sent from the browser.

import { presenceLabel } from './presence.js'

export const FRIENDS_API = '/api/friends'
export const FRIEND_ACTIONS = ['request', 'accept', 'reject', 'cancel', 'remove']

// Status after each action succeeds, for optimistic updates.
const STATUS_AFTER = { request: 'RequestSent', accept: 'Friends', reject: 'None', cancel: 'None', remove: 'None' }

const validId = (userId) => {
  const id = Number(userId)
  return Number.isInteger(id) && id > 0 ? id : 0
}

export function friendStatusUrl(userId) {
  const id = validId(userId)
  if (!id) throw new Error('A valid member id is required.')
  return `${FRIENDS_API}/status/${id}`
}

// The request that performs one action on one other member.
export function friendRequest(action, userId) {
  const id = validId(userId)
  if (!id || !FRIEND_ACTIONS.includes(action)) throw new Error('A valid friend action and member id are required.')
  if (action === 'remove') return { url: `${FRIENDS_API}/${id}`, options: { method: 'DELETE' } }
  return {
    url: `${FRIENDS_API}/${action}`,
    options: { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: id }) },
  }
}

export function statusAfter(action) {
  return STATUS_AFTER[action] ?? 'None'
}

export const FRIEND_LIST_KINDS = { friends: FRIENDS_API, incoming: `${FRIENDS_API}/requests/incoming`, outgoing: `${FRIENDS_API}/requests/outgoing` }
export const FRIEND_PAGE_SIZE = 10

// The address of one page of a list: friends, incoming requests or outgoing requests.
export function friendListUrl(kind, page = 1, pageSize = FRIEND_PAGE_SIZE) {
  const base = FRIEND_LIST_KINDS[kind]
  if (!base) throw new Error('Unknown friend list.')
  const safePage = Math.max(1, Math.floor(Number(page)) || 1)
  const safeSize = Math.min(100, Math.max(1, Math.floor(Number(pageSize)) || FRIEND_PAGE_SIZE))
  return `${base}?page=${safePage}&pageSize=${safeSize}`
}

export function pageCount(total, pageSize = FRIEND_PAGE_SIZE) {
  const size = Math.max(1, Number(pageSize) || FRIEND_PAGE_SIZE)
  return Math.max(1, Math.ceil((Number(total) || 0) / size))
}

// A member's name for display: the display name, else the username, else a plain fallback.
export function friendName(item) {
  return String(item?.displayName ?? '').trim() || String(item?.username ?? '').trim() || `Member ${item?.userId ?? ''}`.trim()
}

// Their public profile, or '' when they have no username to link to.
export function friendProfileHref(item) {
  const username = String(item?.username ?? '').trim()
  return username ? `/user/${encodeURIComponent(username)}` : ''
}

export const FRIENDS_PRESENCE_URL = `${FRIENDS_API}/presence?limit=20`
export const FRIENDS_REFRESH_MS = 60 * 1000

// Rows for the "Friends" group of the left navbar, in the order the API returned them (online first). Items without a valid
// member id are dropped; a friend with no profile link opens the Friends page instead.
export function navbarFriendRows(list, now = Date.now()) {
  return (Array.isArray(list) ? list : [])
    .filter((item) => validId(item?.userId))
    .map((item) => ({
      key: `Friend:${item.userId}`,
      href: friendProfileHref(item) || '/portal/user/friends',
      title: friendName(item),
      online: item.online === true,
      meta: presenceLabel(item, now),
      media: { kind: 'avatar', src: '' },
    }))
}

// What the button shows for each relationship. `confirm` asks before a step that is hard to undo.
export function friendControls(status) {
  switch (status) {
    case 'RequestSent':
      return { label: 'Request sent', actions: [{ action: 'cancel', label: 'Cancel request' }] }
    case 'RequestReceived':
      return { label: 'Wants to be your friend', actions: [{ action: 'accept', label: 'Accept', primary: true }, { action: 'reject', label: 'Decline' }] }
    case 'Friends':
      return { label: 'Friends', actions: [{ action: 'remove', label: 'Remove friend', confirm: true }] }
    case 'None':
      return { label: '', actions: [{ action: 'request', label: 'Add friend', primary: true }] }
    default:
      return null
  }
}

// Plain words for a refused request. A 409 or 404 carries its own message from the API.
export function friendsErrorMessage(status, bodyText) {
  try {
    const message = JSON.parse(bodyText)?.message
    if (typeof message === 'string' && message.trim()) return message
  } catch {
    // Not JSON: use the general messages below.
  }
  if (status === 401) return 'Please sign in to manage friends.'
  return 'Could not update your friends. Please try again.'
}
