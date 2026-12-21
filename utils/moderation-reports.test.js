import { test } from 'node:test'
import assert from 'node:assert/strict'
import { actionErrorMessage, buildReportBody, moderationAccessMessage, reportErrorMessage, toSitePath } from './moderation-reports.js'

const origin = 'https://tag.example'

test('only paths on this site are kept as report links', () => {
  assert.equal(toSitePath('/listing/9?x=1'), '/listing/9?x=1')
  assert.equal(toSitePath('https://tag.example/artist/band?tab=2', origin), '/artist/band?tab=2')
  assert.equal(toSitePath('https://evil.example/x', origin), null)
  assert.equal(toSitePath('https://tag.example/x'), null)
  assert.equal(toSitePath('//evil.example'), null)
  assert.equal(toSitePath('javascript:alert(1)', origin), null)
  assert.equal(toSitePath('/a\\b'), null)
  assert.equal(toSitePath('/a\nb'), null)
  assert.equal(toSitePath(`/${'x'.repeat(500)}`), null)
  assert.equal(toSitePath(''), null)
  assert.equal(toSitePath(null), null)
})

test('the report body carries no user id, falls back to the page path and removes duplicate labels', () => {
  const body = buildReportBody({
    targetType: 'Listing',
    targetId: 9,
    targetURL: 'https://evil.example/x',
    pathname: '/artists/band/listings/art',
    origin,
    description: '  Looks wrong ',
    labelIDs: [5, 5, 7],
  })
  assert.deepEqual(body, {
    targetType: 'Listing',
    targetID: 9,
    targetURL: '/artists/band/listings/art',
    description: 'Looks wrong',
    labelIDs: [5, 7],
  })
  assert.equal('reporterUserId' in body, false)
  assert.equal(buildReportBody({ targetType: 'Venue', targetId: 1, labelIDs: null }).targetURL, null)
})

test('error messages explain what happened without exposing internals', () => {
  assert.equal(reportErrorMessage(401), 'Please sign in to report content.')
  assert.match(reportErrorMessage(400), /could not be sent/)
  assert.equal(reportErrorMessage(500), 'Failed to submit report')
  assert.equal(moderationAccessMessage(404), 'Your account does not have moderator access.')
  assert.equal(moderationAccessMessage(401), 'Please sign in to use moderation.')
  assert.match(moderationAccessMessage(500), /Unable to load/)
  assert.equal(actionErrorMessage(409, JSON.stringify({ message: 'No staff record.' })), 'No staff record.')
  assert.equal(actionErrorMessage(404, 'not json'), 'Your account does not have moderator access.')
  assert.equal(actionErrorMessage(500, ''), 'The action could not be completed.')
})
