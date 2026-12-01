import { promises as fs } from "node:fs"
import path from "node:path"
import QRCode from "qrcode"
import sharp from "sharp"
// A relative import, because the unit tests run in plain Node, which does not know the "@/" alias.
// eslint-disable-next-line import/no-relative-parent-imports
import { MAX_IMAGE_BYTES, isAllowedImageUrl, overlayLayout } from "../utils/ticket-qr.js"

// Draws a ticket's QR code (story #425): the signed payload at the highest error correction level, the Guild logo in the
// middle and the event's picture in the bottom-right corner. The overlays are small enough that the code still scans.

const LOGO_PATH = path.join(process.cwd(), "public", "TAG OFFICIAL", "LOGOS", "TAG (FILLED).png")

let logoCache = null
async function loadLogo() {
	if (!logoCache) logoCache = await fs.readFile(LOGO_PATH)
	return logoCache
}

// A white square with the picture inside, so the overlay is readable against the dots under it.
async function framed(buffer, size, padding, round) {
	const inner = Math.max(1, size - padding * 2)
	const picture = await sharp(buffer).resize(inner, inner, { fit: round ? "cover" : "contain", background: "#ffffff" }).png().toBuffer()
	const shape = round
		? `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`
		: `<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${Math.round(size * 0.12)}" fill="#fff"/></svg>`
	const mask = round
		? `<svg width="${inner}" height="${inner}"><circle cx="${inner / 2}" cy="${inner / 2}" r="${inner / 2}" fill="#fff"/></svg>`
		: null
	const content = mask ? await sharp(picture).composite([{ input: Buffer.from(mask), blend: "dest-in" }]).png().toBuffer() : picture
	return sharp(Buffer.from(shape)).composite([{ input: content, left: padding, top: padding }]).png().toBuffer()
}

// `eventImage` and `logo` are image buffers; both are optional. Returns a PNG buffer.
export async function renderTicketQr({ payload, eventImage, logo, size = 640 }) {
	if (typeof payload !== "string" || !payload) throw new TypeError("A QR payload is required")

	const code = await QRCode.toBuffer(payload, { errorCorrectionLevel: "H", margin: 4, width: size, color: { dark: "#000000", light: "#ffffff" } })
	const { width } = await sharp(code).metadata()
	const layout = overlayLayout(width)
	const layers = []

	const logoBuffer = logo ?? (await loadLogo().catch(() => null))
	if (logoBuffer) {
		layers.push({ input: await framed(logoBuffer, layout.logo.size, Math.round(layout.logo.size * 0.12), false), left: layout.logo.left, top: layout.logo.top })
	}
	if (eventImage) {
		layers.push({ input: await framed(eventImage, layout.badge.size, layout.badge.ring, true), left: layout.badge.left, top: layout.badge.top })
	}

	return sharp(code).composite(layers).png().toBuffer()
}

// Fetches the event's picture if its address is one we trust. Returns a buffer, or null (a ticket never fails over a picture).
export async function fetchEventImage(url) {
	if (!isAllowedImageUrl(url, process.env.TICKET_IMAGE_HOSTS || "")) return null
	try {
		const response = await fetch(url, { signal: AbortSignal.timeout(5000), redirect: "error" })
		if (!response.ok || !String(response.headers.get("content-type") || "").startsWith("image/")) return null
		const length = Number(response.headers.get("content-length") || 0)
		if (length > MAX_IMAGE_BYTES) return null
		const buffer = Buffer.from(await response.arrayBuffer())
		return buffer.length <= MAX_IMAGE_BYTES ? buffer : null
	} catch {
		return null
	}
}
