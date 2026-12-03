const MAX_TEXT = 100
export const DISCOVERY_PAGE_SIZE = 12

const TEXT_KEYS = ['q', 'city', 'state']
const NUMBER_KEYS = ['categoryId']
export const PRICE_OPTIONS = Object.freeze([
  { value: '', label: 'Any price' },
  { value: 'free', label: 'Free' },
  { value: 'paid', label: 'Paid' },
])

export const EMPTY_FILTERS = Object.freeze({ q: '', city: '', state: '', categoryId: '', price: '', from: '', to: '' })

function first(value) {
  return String(Array.isArray(value) ? value[0] ?? '' : value ?? '').trim()
}

function cleanDate(value) {
  const text = first(value)
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`)) ? text : ''
}

// Reads filters from a URL query; unknown keys are ignored, text is trimmed and capped, ids and dates must be well formed.
export function parseDiscoveryQuery(query) {
  const source = query || {}
  const filters = { ...EMPTY_FILTERS }
  for (const key of TEXT_KEYS) filters[key] = first(source[key]).slice(0, MAX_TEXT)
  for (const key of NUMBER_KEYS) filters[key] = /^\d{1,9}$/.test(first(source[key])) ? first(source[key]) : ''
  const price = first(source.price).toLowerCase()
  filters.price = price === 'free' || price === 'paid' ? price : ''
  filters.from = cleanDate(source.from)
  filters.to = cleanDate(source.to)
  return filters
}

// Only the filters that are set, for the page URL.
export function buildPageQuery(filters) {
  const query = {}
  for (const [key, value] of Object.entries(filters || {})) {
    const text = String(value ?? '').trim()
    if (text && key in EMPTY_FILTERS) query[key] = text
  }
  return query
}

// The API query. Day filters become start-of-day / end-of-day instants; price becomes the API's free flag.
export function buildApiQuery(filters, { page = 1, pageSize = DISCOVERY_PAGE_SIZE, artistId = '', venueId = '' } = {}) {
  const params = new URLSearchParams()
  const clean = parseDiscoveryQuery(filters)
  if (clean.q) params.set('q', clean.q)
  if (clean.city) params.set('city', clean.city)
  if (clean.state) params.set('state', clean.state)
  if (clean.categoryId) params.set('categoryId', clean.categoryId)
  if (clean.price) params.set('free', clean.price === 'free' ? 'true' : 'false')
  if (clean.from) params.set('from', `${clean.from}T00:00:00Z`)
  if (clean.to) params.set('to', `${clean.to}T23:59:59Z`)
  if (artistId) params.set('artistId', String(artistId))
  if (venueId) params.set('venueId', String(venueId))
  params.set('page', String(Math.max(1, Number(page) || 1)))
  params.set('pageSize', String(pageSize))
  return params.toString()
}

export function hasActiveFilters(filters) {
  return Object.keys(buildPageQuery(filters)).length > 0
}

export function eventHref(item) {
  return item?.path ? `/events/${encodeURIComponent(item.path)}` : '/events'
}

export function formatPriceFrom(item) {
  if (!item || item.isFree || !item.priceFromCents) return 'Free'
  const dollars = item.priceFromCents / 100
  return `From $${Number.isInteger(dollars) ? dollars : dollars.toFixed(2)}`
}

export function formatLocation(item) {
  return [item?.venueName, [item?.city, item?.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')
}

// The wall-clock start in the event's own time zone (startTime is already wall-clock, so it is read as UTC to avoid shifting it).
export function formatWhen(item) {
  const date = new Date(item?.startTime)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(date)
}

export function describeDates(item) {
  const count = Number(item?.dateCount) || 0
  return count > 1 ? `${count} upcoming dates` : ''
}

export function totalPages(total, pageSize = DISCOVERY_PAGE_SIZE) {
  return Math.max(1, Math.ceil((Number(total) || 0) / pageSize))
}

export function shiftMonth({ year, month }, delta) {
  const index = year * 12 + (month - 1) + delta
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

export function parseMonth(value) {
  const match = /^(\d{4})-(\d{2})$/.exec(first(value))
  if (match && Number(match[2]) >= 1 && Number(match[2]) <= 12) return { year: Number(match[1]), month: Number(match[2]) }
  const now = new Date()
  return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 }
}

export function monthKey({ year, month }) {
  return `${year}-${String(month).padStart(2, '0')}`
}

// The range the calendar asks the API for: the visible weeks, padded a day each side for time zones. Always inside the 62-day limit.
export function monthRange({ year, month }) {
  const from = new Date(Date.UTC(year, month - 1, 1))
  from.setUTCDate(from.getUTCDate() - from.getUTCDay() - 1)
  const to = new Date(Date.UTC(year, month, 1))
  to.setUTCDate(to.getUTCDate() + (6 - to.getUTCDay()) + 1)
  return { from: from.toISOString(), to: to.toISOString() }
}

// Weeks of seven days (Sunday first) with the events of each day, by their wall-clock date.
export function buildMonthGrid({ year, month }, items) {
  const byDay = new Map()
  for (const item of items || []) {
    const day = String(item?.startTime ?? '').slice(0, 10)
    if (!day) continue
    if (!byDay.has(day)) byDay.set(day, [])
    byDay.get(day).push(item)
  }
  const cursor = new Date(Date.UTC(year, month - 1, 1))
  cursor.setUTCDate(cursor.getUTCDate() - cursor.getUTCDay())
  const weeks = []
  do {
    const week = []
    for (let i = 0; i < 7; i += 1) {
      const key = cursor.toISOString().slice(0, 10)
      week.push({ key, day: cursor.getUTCDate(), inMonth: cursor.getUTCMonth() === month - 1, items: byDay.get(key) || [] })
      cursor.setUTCDate(cursor.getUTCDate() + 1)
    }
    weeks.push(week)
  } while (cursor.getUTCMonth() === month - 1)
  return weeks
}
