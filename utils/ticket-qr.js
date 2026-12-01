// Ticket QR images (story #425): where the logo and event picture go, and which picture addresses are safe to fetch.
// Pure functions, so the rules can be tested without drawing anything.

// The QR code uses the highest error correction level (about 30% of it can be lost). Everything is drawn as one small emblem
// in the middle, about 4% of the area: the Guild logo, with the event picture as a round badge over its bottom-right corner.
// The corners stay clear: they hold the finder squares and the alignment pattern scanners rely on. (A badge in the
// bottom-right corner covered that alignment pattern and the code stopped scanning, which the decode tests caught.)
export const EMBLEM_SHARE = 0.2
export const LOGO_SHARE = 0.14
export const BADGE_SHARE = 0.09

// Sizes and positions (pixels) for a finished image of `size` pixels.
export function overlayLayout(size) {
  const total = Math.max(64, Math.round(Number(size) || 0))
  const emblem = Math.round(total * EMBLEM_SHARE)
  const left = Math.round((total - emblem) / 2)
  const logo = Math.round(total * LOGO_SHARE)
  const badge = Math.round(total * BADGE_SHARE)
  const ring = Math.max(2, Math.round(total * 0.008))
  return {
    size: total,
    emblem: { size: emblem, left, top: left },
    logo: { size: logo, left, top: left },
    badge: { size: badge, ring, left: left + emblem - badge, top: left + emblem - badge },
  }
}

// Event pictures come from the platform's own storage. Only https addresses on Azure blob storage (or hosts listed in
// TICKET_IMAGE_HOSTS) are fetched, so a ticket can never make the server call an arbitrary address.
export function isAllowedImageUrl(value, extraHosts = '') {
  let url
  try {
    url = new URL(String(value))
  } catch {
    return false
  }
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return false
  const host = url.hostname.toLowerCase()
  const allowed = String(extraHosts).split(',').map((item) => item.trim().toLowerCase()).filter(Boolean)
  return host.endsWith('.blob.core.windows.net') || allowed.includes(host)
}

export const MAX_IMAGE_BYTES = 3 * 1024 * 1024

// A safe file name for an attachment, for example "ticket-3-general-admission.png".
export function ticketFileName(index, ticketType) {
  const slug = String(ticketType || 'ticket').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
  return `ticket-${index}-${slug || 'ticket'}.png`
}
