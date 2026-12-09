import { normalizeEvent } from './venue-events.js'
import { fetchJsonWithSession } from './venue-form.js'

const text = (value) => String(value ?? '').trim()

// Loads the artist a signed-in user wants to manage events for. The API decides who may: the manage list answers 403 to anyone
// who is not one of the artist's users (or staff), and that is treated as "not found". Returns { notFound } or { artist, events }.
export async function loadManagedArtist({ req, slug, fetchApi }) {
  const key = text(slug)
  if (!key) return { notFound: true }

  const raw = await fetchJsonWithSession({ req, path: `/artist/${encodeURIComponent(key)}`, fetchApi })
  const id = Number(raw?.artistID ?? raw?.ArtistID)
  if (!Number.isInteger(id) || id <= 0) return { notFound: true }

  const list = await fetchJsonWithSession({ req, path: `/event/artist/${id}/manage`, fetchApi })
  if (!Array.isArray(list)) return { notFound: true }

  return {
    artist: { id, name: text(raw.title ?? raw.Title), slug: text(raw.path ?? raw.Path) || key },
    events: list.map(normalizeEvent),
  }
}

// The address that searches the public venue directory for the venue picker.
export function venueSearchUrl(query, limit = 8) {
  const params = new URLSearchParams()
  const q = text(query).slice(0, 100)
  if (q) params.set('q', q)
  params.set('limit', String(Math.min(Math.max(Number(limit) || 8, 1), 20)))
  return `/api/venue/list?${params}`
}

// One venue from the directory as a choice: { id, name, place } or null when it has no id.
export function normalizeVenueChoice(raw) {
  const id = Number(raw?.venueID ?? raw?.VenueID ?? raw?.id)
  if (!Number.isInteger(id) || id <= 0) return null
  const place = [text(raw?.city), text(raw?.state)].filter(Boolean).join(', ')
  return { id, name: text(raw?.name ?? raw?.Name) || 'Venue', place }
}
