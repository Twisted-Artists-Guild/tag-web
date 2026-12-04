const DAY_MS = 86400000

export function isoDay(date) {
  return date.toISOString().slice(0, 10)
}

// The last N days ending today, as day strings for the date inputs.
export function defaultRange(days = 30, now = new Date()) {
  return { from: isoDay(new Date(now.getTime() - days * DAY_MS)), to: isoDay(now) }
}

function validDay(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
}

// The report URL for a day range; the end day is inclusive. Returns '' for a bad or over-long range.
export function reportUrl({ from, to }, maxDays = 366) {
  if (!validDay(from) || !validDay(to)) return ''
  const start = Date.parse(`${from}T00:00:00Z`)
  const end = Date.parse(`${to}T00:00:00Z`) + DAY_MS
  if (end <= start || (end - start) / DAY_MS > maxDays) return ''
  return `/api/staff/event-report?${new URLSearchParams({ from: new Date(start).toISOString(), to: new Date(end).toISOString() })}`
}

export function reconciliationMessage(rec) {
  if (!rec) return ''
  if (rec.balanced) return 'Ticket sales and the ledger agree.'
  return `Ticket sales and the ledger differ: ${rec.ticketCount} tickets vs ${rec.transactionQuantity} ledger tickets, ${rec.differenceCents} cents apart.`
}
