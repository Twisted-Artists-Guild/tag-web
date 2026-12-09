import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadManagedArtist, normalizeVenueChoice, venueSearchUrl } from './artist-events.js'
import { createArtistEvent, emptyEventForm } from './venue-events.js'

const req = { cookies: { 'next-auth.session-token': 'token' } }

test('an artist event is created through the artist address with the chosen venue', async () => {
  let sent
  const form = { ...emptyEventForm(), title: 'Studio Show', startTime: '2027-08-01T18:00', endTime: '2027-08-01T20:00' }
  const result = await createArtistEvent({
    artistId: '5',
    venueId: '12',
    form,
    fetchFn: async (path, init) => {
      sent = { path, init }
      return new Response(JSON.stringify({ EventID: 9, Status: 'Draft' }), { status: 201 })
    },
  })
  assert.equal(sent.path, '/api/event/artist/5')
  assert.equal(sent.init.method, 'POST')
  const body = JSON.parse(sent.init.body)
  assert.equal(body.venueID, 12)
  assert.equal(body.title, 'Studio Show')
  assert.equal(result.ok, true)
})

test('the artist loader lets in only what the API lets in', async () => {
  const api = (managePayload, manageStatus = 200) => async (path) => {
    if (path === '/artist/ArtByEm') return new Response(JSON.stringify({ artistID: 2, title: 'Art by Em', path: 'ArtByEm' }), { status: 200 })
    if (path === '/event/artist/2/manage') return new Response(JSON.stringify(managePayload), { status: manageStatus })
    return new Response('', { status: 404 })
  }

  const owner = await loadManagedArtist({ req, slug: ' ArtByEm ', fetchApi: api([{ eventID: 7, title: 'Show', status: 0 }]) })
  assert.deepEqual(owner.artist, { id: 2, name: 'Art by Em', slug: 'ArtByEm' })
  assert.equal(owner.events.length, 1)
  assert.equal(owner.events[0].id, 7)

  assert.equal((await loadManagedArtist({ req, slug: 'ArtByEm', fetchApi: api({ message: 'no' }, 403) })).notFound, true)
  assert.equal((await loadManagedArtist({ req: { cookies: {} }, slug: 'ArtByEm', fetchApi: api([]) })).notFound, true)
  assert.equal((await loadManagedArtist({ req, slug: 'nope', fetchApi: api([]) })).notFound, true)
  assert.equal((await loadManagedArtist({ req, slug: '  ', fetchApi: api([]) })).notFound, true)
})

test('the venue picker searches the directory and reads its results', () => {
  assert.equal(venueSearchUrl('  Hall  '), '/api/venue/list?q=Hall&limit=8')
  assert.equal(venueSearchUrl('', 500), '/api/venue/list?limit=20')
  assert.deepEqual(normalizeVenueChoice({ venueID: 13, name: 'Terminal West', city: 'Atlanta', state: 'GA' }), { id: 13, name: 'Terminal West', place: 'Atlanta, GA' })
  assert.equal(normalizeVenueChoice({ name: 'No id' }), null)
})
