// The staff screen for moderators (story #505). The API decides who may grant or revoke and audits every change.

export const MODERATORS_API = '/api/moderators'

export function moderatorUrl(userId) {
  const id = Number(userId)
  if (!Number.isInteger(id) || id <= 0) throw new Error('A valid user id is required.')
  return `${MODERATORS_API}/${id}`
}

// Explains a refused request in plain words. A 409 or 400 carries its own message from the API.
export function moderatorsErrorMessage(status, bodyText) {
  try {
    const message = JSON.parse(bodyText)?.message
    if (typeof message === 'string' && message.trim()) return message
  } catch {
    // Not JSON: use the general messages below.
  }
  if (status === 401) return 'Please sign in.'
  if (status === 404 || status === 403) return 'Your account cannot manage moderators.'
  return 'Something went wrong. Please try again.'
}

export function withoutModerator(moderators, userId) {
  return (moderators ?? []).filter((moderator) => moderator.userId !== userId)
}

// Moderators without an active staff record can read reports but cannot take actions.
export function needsStaffRecord(moderator) {
  return moderator?.hasActiveStaffRecord === false
}

export function moderatorLabel(moderator) {
  const name = String(moderator?.preferredName ?? '').trim()
  const username = moderator?.username ? `@${moderator.username}` : ''
  return [name, username].filter(Boolean).join(' ') || `User ${moderator?.userId ?? ''}`.trim()
}
