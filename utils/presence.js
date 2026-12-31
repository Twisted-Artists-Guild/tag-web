// Presence (feature #265): the site tells the API every minute that a signed-in member is active, and shows which friends are online.
// The API stores the time at most once a minute and counts a member as online for 5 minutes after their last heartbeat.

export const PRESENCE_HEARTBEAT_URL = '/api/presence/heartbeat'
export const HEARTBEAT_INTERVAL_MS = 60 * 1000

// Whether a heartbeat should go out now: only while the tab is visible, and not more often than the interval.
export function shouldSendHeartbeat({ now, lastSentAt, visible, intervalMs = HEARTBEAT_INTERVAL_MS }) {
  if (!visible) return false
  if (!Number.isFinite(lastSentAt)) return true
  return now - lastSentAt >= intervalMs
}

// "Online", "Last seen 5 minutes ago" or '' when nothing is known. `item` comes from the friends list.
export function presenceLabel(item, now = Date.now()) {
  if (item?.online === true) return 'Online'
  const seen = item?.lastSeenAt ? Date.parse(item.lastSeenAt) : NaN
  if (!Number.isFinite(seen) || seen > now + 60 * 1000) return ''
  const minutes = Math.max(1, Math.floor((now - seen) / 60000))
  if (minutes < 60) return `Last seen ${minutes} minute${minutes === 1 ? '' : 's'} ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `Last seen ${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.floor(hours / 24)
  return days < 30 ? `Last seen ${days} day${days === 1 ? '' : 's'} ago` : 'Last seen a while ago'
}
