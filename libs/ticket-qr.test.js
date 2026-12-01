import { test } from 'node:test'
import assert from 'node:assert/strict'
import jsQR from 'jsqr'
import sharp from 'sharp'
import { fetchEventImage, renderTicketQr } from './ticket-qr.js'

// A payload the same shape as the API's: TAGT1.{eventId}.{identifier}.{keyId}.{signature}
const PAYLOAD = 'TAGT1.42.20260811_1700_studio_s_wednesday_class_3f9a0c1d5e7b42a6b8c0d1e2f3a4b5c6.k1.Zm9vYmFyYmF6cXV4Zm9vYmFyYmF6cXV4Zm9vYmFyYmF6cXV4'

const picture = (color) => sharp({ create: { width: 240, height: 180, channels: 3, background: color } }).png().toBuffer()

// Reads the QR code out of a finished PNG, the way a phone camera would.
async function scan(png) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  return jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data ?? null
}

test('a ticket code with the Guild logo and the event picture still scans', async () => {
  const png = await renderTicketQr({ payload: PAYLOAD, eventImage: await picture('#cc3333') })
  assert.equal(await scan(png), PAYLOAD)
})

test('it still scans when the image is small, as on a phone or in an email', async () => {
  for (const size of [320, 256]) {
    const png = await renderTicketQr({ payload: PAYLOAD, eventImage: await picture('#3366cc'), size })
    assert.equal(await scan(png), PAYLOAD, `size ${size}`)
  }
})

test('it scans with only the logo, with neither, and with a dark or light event picture', async () => {
  assert.equal(await scan(await renderTicketQr({ payload: PAYLOAD })), PAYLOAD)
  assert.equal(await scan(await renderTicketQr({ payload: PAYLOAD, logo: false })), PAYLOAD)
  assert.equal(await scan(await renderTicketQr({ payload: PAYLOAD, eventImage: await picture('#000000') })), PAYLOAD)
  assert.equal(await scan(await renderTicketQr({ payload: PAYLOAD, eventImage: await picture('#ffffff') })), PAYLOAD)
})

test('the image is a square PNG with the overlays drawn on it', async () => {
  const plain = await renderTicketQr({ payload: PAYLOAD, logo: false })
  const branded = await renderTicketQr({ payload: PAYLOAD, eventImage: await picture('#cc3333') })
  const meta = await sharp(branded).metadata()
  assert.equal(meta.format, 'png')
  assert.equal(meta.width, meta.height)
  assert.ok(meta.width >= 600)
  assert.notDeepEqual(await sharp(plain).raw().toBuffer(), await sharp(branded).raw().toBuffer())
})

test('different payloads give different codes, and an empty payload is refused', async () => {
  const other = await renderTicketQr({ payload: PAYLOAD.replace('.42.', '.43.') })
  assert.equal(await scan(other), PAYLOAD.replace('.42.', '.43.'))
  await assert.rejects(() => renderTicketQr({ payload: '' }), TypeError)
  await assert.rejects(() => renderTicketQr({}), TypeError)
})

test('a picture address that is not trusted is never fetched', async () => {
  const originalFetch = globalThis.fetch
  let called = false
  globalThis.fetch = async () => { called = true; return new Response('x') }
  try {
    for (const url of ['http://tagpics.blob.core.windows.net/a.png', 'https://example.com/a.png', 'https://127.0.0.1/a.png', 'not a url', '']) {
      assert.equal(await fetchEventImage(url), null)
    }
    assert.equal(called, false)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('a trusted picture is fetched, but an oversized or non-image one is dropped', async () => {
  const originalFetch = globalThis.fetch
  const png = await picture('#33aa33')
  try {
    globalThis.fetch = async () => new Response(png, { headers: { 'content-type': 'image/png' } })
    assert.deepEqual(await fetchEventImage('https://tagpics.blob.core.windows.net/e/profile.png'), png)

    globalThis.fetch = async () => new Response('<html>', { headers: { 'content-type': 'text/html' } })
    assert.equal(await fetchEventImage('https://tagpics.blob.core.windows.net/e/profile.png'), null)

    globalThis.fetch = async () => new Response(png, { headers: { 'content-type': 'image/png', 'content-length': String(10 * 1024 * 1024) } })
    assert.equal(await fetchEventImage('https://tagpics.blob.core.windows.net/e/profile.png'), null)

    globalThis.fetch = async () => { throw new Error('network') }
    assert.equal(await fetchEventImage('https://tagpics.blob.core.windows.net/e/profile.png'), null)
  } finally {
    globalThis.fetch = originalFetch
  }
})
