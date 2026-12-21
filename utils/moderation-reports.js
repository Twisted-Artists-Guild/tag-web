// Helpers for sending content reports and showing moderation errors (story #504). The API decides who may report or moderate and
// takes the reporter and staff member from the sign-in token; the browser only sends what was reported.

const MAX_URL_LENGTH = 500

const hasControlCharacter = (text) => [...text].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)

// A report link must be a path on this site. A full address on this site is cut down to its path; anything else is dropped.
export function toSitePath(value, origin = '') {
  const text = String(value ?? '').trim()
  if (!text || text.length > MAX_URL_LENGTH || hasControlCharacter(text)) return null
  if (text.startsWith('/')) return text.startsWith('//') || text.includes('\\') ? null : text
  try {
    const url = new URL(text)
    return origin && url.origin === origin ? toSitePath(`${url.pathname}${url.search}`) : null
  } catch {
    return null
  }
}

export function buildReportBody({ targetType, targetId, targetURL, pathname, origin, description, labelIDs }) {
  return {
    targetType,
    targetID: targetId,
    targetURL: toSitePath(targetURL, origin) ?? toSitePath(pathname, origin),
    description: String(description ?? '').trim(),
    labelIDs: [...new Set(labelIDs ?? [])],
  }
}

export function reportErrorMessage(status) {
  if (status === 401) return 'Please sign in to report content.'
  if (status === 400) return 'That report could not be sent. Please check it and try again.'
  return 'Failed to submit report'
}

// What the moderation page says when the API refuses it. Anyone who is not a moderator gets 404 by design.
export function moderationAccessMessage(status) {
  if (status === 401) return 'Please sign in to use moderation.'
  if (status === 404 || status === 403) return 'Your account does not have moderator access.'
  return 'Unable to load reports. Please try again.'
}

// The API explains a refused action in a message (for example when the moderator has no staff record).
export function actionErrorMessage(status, bodyText) {
  try {
    const message = JSON.parse(bodyText)?.message
    if (typeof message === 'string' && message.trim()) return message
  } catch {
    // Not JSON: fall through to the general messages.
  }
  if (status === 401 || status === 403 || status === 404) return moderationAccessMessage(status)
  return 'The action could not be completed.'
}
