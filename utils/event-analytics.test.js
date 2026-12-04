import assert from 'node:assert/strict'
import test from 'node:test'
import { analyticsUrl, formatMoney, formatRate, summaryTiles } from './event-analytics.js'

test('money and rates format for people', () => {
  assert.equal(formatMoney(123456), '$1,234.56')
  assert.equal(formatMoney(undefined), '$0.00')
  assert.equal(formatRate(0.6), '60%')
  assert.equal(formatRate(0.3333), '33.3%')
  assert.equal(formatRate(null), '—')
})

test('the summary tiles show unset capacity as such', () => {
  const tiles = summaryTiles({ capacity: null, sold: 5, remaining: null, redeemed: 3, attendanceRate: 0.6, noShows: 2, noShowRate: 0.4, revenue: { grossCents: 8000 } })
  const by = Object.fromEntries(tiles.map((t) => [t.label, t.value]))
  assert.equal(by.Capacity, 'Not set')
  assert.equal(by['No-shows'], '2 (40%)')
  assert.equal(by['Gross sales'], '$80.00')
  assert.deepEqual(summaryTiles(null), [])
})

test('the analytics URL only accepts positive whole ids', () => {
  assert.equal(analyticsUrl(7), '/api/event/7/analytics')
  assert.equal(analyticsUrl(7, 3), '/api/event/7/analytics?occurrenceId=3')
  assert.equal(analyticsUrl('x'), '')
  assert.equal(analyticsUrl(7, '1; drop'), '/api/event/7/analytics')
})
