// Friends (feature #265): how the signed-in member is connected to one other member, and the actions that change it.
// The API takes the member from the sign-in, so only the OTHER member's id is ever sent from the browser.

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
