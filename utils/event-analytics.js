export function formatMoney(cents) {
  const value = (Number(cents) || 0) / 100
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function formatRate(rate) {
  return rate === null || rate === undefined ? '—' : `${Math.round(rate * 1000) / 10}%`
}

export function formatCount(value) {
  return value === null || value === undefined ? 'Not set' : String(value)
}

// The headline tiles for the analytics panel, in display order.
export function summaryTiles(data) {
  if (!data) return []
  return [
    { label: 'Capacity', value: formatCount(data.capacity) },
    { label: 'Sold', value: String(data.sold ?? 0) },
    { label: 'Remaining', value: formatCount(data.remaining) },
    { label: 'Checked in', value: String(data.redeemed ?? 0) },
    { label: 'Attendance', value: formatRate(data.attendanceRate) },
    { label: 'No-shows', value: `${data.noShows ?? 0} (${formatRate(data.noShowRate)})` },
    { label: 'Repeat attendees', value: String(data.repeatAttendees ?? 0) },
    { label: 'Gross sales', value: formatMoney(data.revenue?.grossCents) },
    { label: 'Platform fees', value: formatMoney(data.revenue?.platformFeeCents) },
    { label: 'Net to organizer', value: formatMoney(data.revenue?.netCents) },
  ]
}

export function analyticsUrl(eventId, occurrenceId) {
  const id = Number(eventId)
  if (!Number.isInteger(id) || id <= 0) return ''
  const date = Number(occurrenceId)
  return `/api/event/${id}/analytics${Number.isInteger(date) && date > 0 ? `?occurrenceId=${date}` : ''}`
}
