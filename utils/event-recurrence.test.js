import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildRulePayload,
  cancelOccurrence,
  clearRecurrence,
  describeRule,
  emptyRecurrenceForm,
  loadOccurrences,
  normalizeOccurrences,
  ruleToForm,
  saveRecurrence,
  updateOccurrence,
  validateRecurrenceForm,
} from './event-recurrence.js'

const WED = '2026-08-12T18:00:00Z'

test('the form starts on the weekday of the first date', () => {
  assert.deepEqual(emptyRecurrenceForm(WED).days, ['Wednesday'])
  assert.deepEqual(emptyRecurrenceForm('').days, [])
})

test('a weekly form becomes the API rule, with the end the organizer chose', () => {
  const form = { ...emptyRecurrenceForm(WED), days: ['Wednesday', 'Friday'], interval: '2', count: '8' }
  assert.deepEqual(buildRulePayload(form), { frequency: 'Weekly', interval: 2, daysOfWeek: ['Wednesday', 'Friday'], count: 8 })
  assert.deepEqual(buildRulePayload({ ...form, endMode: 'until', until: '2026-12-31' }).until, '2026-12-31T00:00:00Z')
  assert.equal('count' in buildRulePayload({ ...form, endMode: 'year' }), false)
})

test('a monthly form sends the week only when one is chosen', () => {
  const monthly = { ...emptyRecurrenceForm(WED), frequency: 'Monthly', nth: '3' }
  assert.equal(buildRulePayload(monthly).nthWeekday, 3)
  assert.equal('nthWeekday' in buildRulePayload({ ...monthly, nth: '' }), false)
  assert.equal('daysOfWeek' in buildRulePayload(monthly), false)
})

test('the form checks the interval, the days, the count and the last date', () => {
  assert.deepEqual(validateRecurrenceForm(emptyRecurrenceForm(WED), WED), {})
  assert.ok(validateRecurrenceForm({ ...emptyRecurrenceForm(WED), interval: '0' }, WED).interval)
  assert.ok(validateRecurrenceForm({ ...emptyRecurrenceForm(WED), interval: '13' }, WED).interval)
  assert.ok(validateRecurrenceForm({ ...emptyRecurrenceForm(WED), days: ['Monday'] }, WED).days)
  assert.ok(validateRecurrenceForm({ ...emptyRecurrenceForm(WED), count: '0' }, WED).count)
  assert.ok(validateRecurrenceForm({ ...emptyRecurrenceForm(WED), count: '261' }, WED).count)
  assert.ok(validateRecurrenceForm({ ...emptyRecurrenceForm(WED), endMode: 'until', until: '' }, WED).until)
  assert.ok(validateRecurrenceForm({ ...emptyRecurrenceForm(WED), endMode: 'until', until: '2026-08-01' }, WED).until)
})

test('rules are described in plain words', () => {
  assert.equal(describeRule(null), 'Does not repeat')
  assert.equal(describeRule({ frequency: 'Weekly', interval: 1, daysOfWeek: ['Wednesday'], count: 10 }, WED), 'Every Wednesday, 10 times')
  assert.equal(describeRule({ Frequency: 'Weekly', Interval: 2, DaysOfWeek: ['Tuesday'] }, '2026-08-11T18:00:00Z'), 'Every 2 weeks on Tuesday')
  assert.equal(describeRule({ frequency: 'Weekly', interval: 1, daysOfWeek: ['Saturday', 'Sunday'] }, '2026-08-15T18:00:00Z'), 'Every Saturday and Sunday')
  assert.equal(describeRule({ frequency: 'Monthly', interval: 1, nthWeekday: 3 }, '2026-08-21T18:00:00Z'), 'The third Friday of every month')
  assert.equal(describeRule({ frequency: 'Monthly', interval: 1, until: '2026-12-31T00:00:00Z' }, WED), 'On the same day every month, until 2026-12-31')
})

test('a saved rule is read back into the form, in either casing', () => {
  const form = ruleToForm({ Frequency: 'Monthly', Interval: 2, NthWeekday: -1, Count: 6 }, WED)
  assert.equal(form.frequency, 'Monthly')
  assert.equal(form.nth, '-1')
  assert.equal(form.endMode, 'count')
  assert.equal(ruleToForm(null, WED).frequency, 'Weekly')
})

test('dates are read in either casing, and a bad response is safe', () => {
  const data = normalizeOccurrences({
    Recurrence: { frequency: 'Weekly' },
    CanManage: true,
    Occurrences: [{ EventOccurrenceID: 4, StartTime: '2026-08-12T18:00:00Z', EndTime: '2026-08-12T20:00:00Z', Status: 'Cancelled', IsModified: true, CapacityOverride: 5 }, { StartTime: 'x' }],
  })
  assert.equal(data.canManage, true)
  assert.equal(data.occurrences.length, 1)
  assert.deepEqual([data.occurrences[0].cancelled, data.occurrences[0].modified, data.occurrences[0].capacityOverride], [true, true, 5])
  assert.deepEqual(normalizeOccurrences(null), { rule: null, canManage: false, occurrences: [] })
})

test('the calls use the event endpoints, and failures are reported not thrown', async () => {
  const calls = []
  const fetchFn = async (path, init) => { calls.push([init.method, path, init.body]); return new Response('{}', { status: 200 }) }
  await saveRecurrence({ eventId: 9, form: emptyRecurrenceForm(WED), fetchFn })
  await clearRecurrence({ eventId: 9, fetchFn })
  await cancelOccurrence({ eventId: 9, occurrenceId: 3, fetchFn })
  await updateOccurrence({ eventId: 9, occurrenceId: 3, changes: { capacityOverride: 4 }, fetchFn })
  assert.deepEqual(calls.map((c) => c.slice(0, 2)), [['PUT', '/api/event/9/recurrence'], ['DELETE', '/api/event/9/recurrence'], ['POST', '/api/event/9/occurrences/3/cancel'], ['PUT', '/api/event/9/occurrences/3']])
  assert.equal(calls[3][2], '{"capacityOverride":4}')

  const refused = await saveRecurrence({ eventId: 9, form: emptyRecurrenceForm(WED), fetchFn: async () => new Response(JSON.stringify({ message: 'It must repeat weekly or monthly.' }), { status: 400 }) })
  assert.equal(refused.ok, false)
  assert.match(refused.message, /weekly or monthly/)
  const down = await loadOccurrences({ eventId: 9, fetchFn: async () => { throw new Error('offline') } })
  assert.equal(down.ok, false)
  assert.match(down.message, /connection/)
})
