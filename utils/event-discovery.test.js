import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildApiQuery,
  buildMonthGrid,
  buildPageQuery,
  eventHref,
  formatPriceFrom,
  monthRange,
  parseDiscoveryQuery,
  parseMonth,
  shiftMonth,
  totalPages,
} from './event-discovery.js'

test('filters from the URL are cleaned', () => {
  const filters = parseDiscoveryQuery({ q: '  jazz ', categoryId: '3x', price: 'FREE', from: '2027-02-30x', to: '2027-09-01', evil: '1' })
  assert.deepEqual(filters, { q: 'jazz', city: '', state: '', categoryId: '', price: 'free', from: '', to: '2027-09-01' })
  assert.deepEqual(buildPageQuery(filters), { q: 'jazz', price: 'free', to: '2027-09-01' })
})

test('the API query carries the filters, free flag and paging', () => {
  const query = new URLSearchParams(buildApiQuery({ q: 'a b', price: 'paid', from: '2027-08-01', categoryId: '4' }, { page: 2, artistId: 7 }))
  assert.equal(query.get('q'), 'a b')
  assert.equal(query.get('free'), 'false')
  assert.equal(query.get('from'), '2027-08-01T00:00:00Z')
  assert.equal(query.get('categoryId'), '4')
  assert.equal(query.get('artistId'), '7')
  assert.equal(query.get('page'), '2')
  assert.equal(query.has('to'), false)
})

test('prices, links and paging read well', () => {
  assert.equal(formatPriceFrom({ isFree: true }), 'Free')
  assert.equal(formatPriceFrom({ priceFromCents: 1500 }), 'From $15')
  assert.equal(formatPriceFrom({ priceFromCents: 1550 }), 'From $15.50')
  assert.equal(eventHref({ path: 'jazz night' }), '/events/jazz%20night')
  assert.equal(totalPages(0), 1)
  assert.equal(totalPages(25), 3)
})

test('months shift across years and the range stays within the API limit', () => {
  assert.deepEqual(shiftMonth({ year: 2027, month: 12 }, 1), { year: 2028, month: 1 })
  assert.deepEqual(shiftMonth({ year: 2027, month: 1 }, -1), { year: 2026, month: 12 })
  assert.deepEqual(parseMonth('2027-08'), { year: 2027, month: 8 })
  const { from, to } = monthRange({ year: 2027, month: 8 })
  assert.ok((Date.parse(to) - Date.parse(from)) / 86400000 <= 62)
})

test('the month grid places events on their days in whole weeks', () => {
  const weeks = buildMonthGrid({ year: 2027, month: 8 }, [
    { title: 'A', startTime: '2027-08-11T19:00:00Z' },
    { title: 'B', startTime: '2027-08-11T21:00:00Z' },
    { title: 'C', startTime: '2027-09-01T10:00:00Z' },
  ])
  assert.ok(weeks.every((week) => week.length === 7))
  const days = weeks.flat()
  assert.equal(days.find((d) => d.key === '2027-08-11').items.length, 2)
  assert.equal(days.find((d) => d.key === '2027-09-01').inMonth, false)
  assert.equal(days.find((d) => d.key === '2027-08-01').inMonth, true)
})
