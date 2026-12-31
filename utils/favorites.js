// Favorites (feature #142): which artists, listings, venues and events the signed-in member has saved.
// The API takes the member from the sign-in, so no user id is ever sent from the browser.

export const FAVORITES_API = '/api/favorites'
export const FAVORITE_TYPES = ['Artist', 'Listing', 'Venue', 'Event']

// A stable key for one item, or '' when the type or id is not valid.
export function favoriteKey(type, id) {
  const itemId = Number(id)
  if (!FAVORITE_TYPES.includes(type) || !Number.isInteger(itemId) || itemId <= 0) return ''
  return `${type}:${itemId}`
}

export function favoriteKeysFromList(list) {
  const keys = new Set()
  for (const favorite of Array.isArray(list) ? list : []) {
    const key = favoriteKey(favorite?.targetType, favorite?.targetId)
    if (key) keys.add(key)
  }
  return keys
}

// The request that saves or removes one favorite.
export function favoriteRequest(type, id, save) {
  const key = favoriteKey(type, id)
  if (!key) throw new Error('A valid favorite type and id are required.')
  const itemId = Number(id)
  if (save) {
    return {
      url: FAVORITES_API,
      options: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetType: type, targetId: itemId }),
      },
    }
  }
  return { url: `${FAVORITES_API}/${type}/${itemId}`, options: { method: 'DELETE' } }
}

// A copy of the keys with one item added or removed.
export function withFavorite(keys, key, saved) {
  const next = new Set(keys)
  if (saved) next.add(key)
  else next.delete(key)
  return next
}

// Plain words for a refused request. A 409 or 404 carries its own message from the API.
export function favoritesErrorMessage(status, bodyText) {
  try {
    const message = JSON.parse(bodyText)?.message
    if (typeof message === 'string' && message.trim()) return message
  } catch {
    // Not JSON: use the general messages below.
  }
  if (status === 401) return 'Please sign in to save favorites.'
  return 'Could not update your favorites. Please try again.'
}

export function favoriteLabel(name, saved) {
  const subject = String(name ?? '').trim()
  return saved
    ? `Remove${subject ? ` ${subject}` : ''} from favorites`
    : `Add${subject ? ` ${subject}` : ''} to favorites`
}

const NAVBAR_GROUPS = [
  { key: 'artists', title: 'Artists', media: 'avatar' },
  { key: 'listings', title: 'Art listings', media: 'thumb' },
  { key: 'venues', title: 'Venues', media: 'avatar' },
  { key: 'events', title: 'Events', media: 'thumb' },
]

// Only site paths are used as links, and only web addresses or site paths as images.
const isSitePath = (value) => typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')
const isImageSource = (value) => typeof value === 'string' && (isSitePath(value) || /^https?:\/\//i.test(value))

// Turns the answer of GET /api/favorites/seed-navbar into the groups the left sidebar shows. Empty groups are kept out.
export function navbarFavoriteGroups(data) {
  return NAVBAR_GROUPS.map((group) => ({
    key: group.key,
    title: group.title,
    media: group.media,
    rows: (Array.isArray(data?.[group.key]) ? data[group.key] : [])
      .filter((item) => favoriteKey(item?.targetType, item?.targetId) && isSitePath(item?.href) && String(item?.label ?? '').trim())
      .map((item) => ({
        key: favoriteKey(item.targetType, item.targetId),
        targetType: item.targetType,
        targetId: Number(item.targetId),
        href: item.href,
        title: String(item.label).trim(),
        media: { kind: group.media, src: isImageSource(item.imageUrl) ? item.imageUrl : '' },
      })),
  })).filter((group) => group.rows.length > 0)
}
