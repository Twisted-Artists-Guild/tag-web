// Pure helpers for the header bell: turning event notifications into bell items, and the order they are shown in.
// Kept apart from notification-items.js so they can be tested in plain Node.

// `events` are normalized event notifications (utils/event-notifications.js).
export function toEventHeaderItems(events, formatRelativeTime, avatar) {
  return (Array.isArray(events) ? events : []).map((event) => ({
    type: "events",
    href: event.href || "/tickets",
    title: event.title,
    body: event.body,
    time: formatRelativeTime(event.createdAt),
    avatar,
    createdAt: event.createdAt,
    pinned: event.pinned === true,
    unread: event.read !== true,
  }))
}

// Pinned first (reminders until the event ends), then the newest.
export function sortHeaderItems(items) {
  return [...items].sort((a, b) => {
    if ((a.pinned === true) !== (b.pinned === true)) return a.pinned === true ? -1 : 1
    const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0
    const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0
    return bTime - aTime
  })
}
