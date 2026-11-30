/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/

import { useEffect, useId, useState } from "react"
import {
  NTH_OPTIONS,
  WEEKDAYS,
  cancelOccurrence,
  clearRecurrence,
  describeRule,
  loadOccurrences,
  ruleToForm,
  saveRecurrence,
  updateOccurrence,
  validateRecurrenceForm,
} from "@/utils/event-recurrence"
import { formatEventWhen } from "@/utils/venue-page"

const inputTime = (value) => String(value || "").slice(0, 16)
const asApiTime = (value) => `${value}:00Z`

// How an event repeats, and its dates. Changing the schedule keeps dates that were cancelled or changed by hand.
export default function EventRecurrencePanel({ eventId, startTime }) {
  const uid = useId()
  const idOf = (name) => `${uid}-${name}`
  const [state, setState] = useState({ loading: true, error: "", data: null })
  const [form, setForm] = useState(() => ruleToForm(null, startTime))
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [editing, setEditing] = useState(null)

  useEffect(() => {
    let cancelled = false
    loadOccurrences({ eventId }).then((result) => {
      if (cancelled) return
      if (result.ok) {
        setState({ loading: false, error: "", data: result.data })
        setForm(ruleToForm(result.data.rule, startTime))
      } else {
        setState({ loading: false, error: result.message, data: null })
      }
    })
    return () => {
      cancelled = true
    }
  }, [eventId, startTime])

  const run = async (action) => {
    setBusy(true)
    setMessage("")
    const result = await action()
    if (!result.ok) {
      setBusy(false)
      setMessage(result.message)
      return false
    }
    const fresh = await loadOccurrences({ eventId })
    if (fresh.ok) {
      setState({ loading: false, error: "", data: fresh.data })
      setForm(ruleToForm(fresh.data.rule, startTime))
    }
    setBusy(false)
    return true
  }

  const toggleDay = (day) => {
    setForm((previous) => ({ ...previous, days: previous.days.includes(day) ? previous.days.filter((d) => d !== day) : [...previous.days, day] }))
    setErrors((previous) => ({ ...previous, days: undefined }))
  }

  const save = async (e) => {
    e.preventDefault()
    const found = validateRecurrenceForm(form, startTime)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    await run(() => saveRecurrence({ eventId, form }))
  }

  const saveEdit = async () => {
    const changes = { startTime: asApiTime(editing.start), endTime: asApiTime(editing.end) }
    if (editing.capacity !== "") changes.capacityOverride = Number(editing.capacity)
    else changes.clearCapacityOverride = true
    if (await run(() => updateOccurrence({ eventId, occurrenceId: editing.id, changes }))) setEditing(null)
  }

  if (state.loading) return <div className="card bg-base-100 border border-base-300 shadow"><div className="card-body"><span className="loading loading-spinner loading-sm" aria-label="Loading schedule" /></div></div>
  if (!state.data) return <div role="alert" className="alert alert-error">{state.error}</div>

  const { rule, canManage, occurrences } = state.data
  const field = (name) => ({ id: idOf(name), "aria-invalid": errors[name] ? "true" : "false", "aria-describedby": errors[name] ? idOf(`${name}-error`) : undefined })
  const fieldError = (name) => (errors[name] ? <p id={idOf(`${name}-error`)} className="text-sm text-error mt-1">{errors[name]}</p> : null)

  return (
    <section className="card bg-base-100 border border-base-300 shadow" aria-labelledby={idOf("heading")}>
      <div className="card-body gap-4">
        <div>
          <h2 id={idOf("heading")} className="text-xl font-bold">Schedule</h2>
          <p className="text-sm text-base-content/70">{describeRule(rule, startTime)}. The event&apos;s start and end above are the first date; later dates repeat its length.</p>
        </div>

        {canManage ? (
          <form onSubmit={save} className="space-y-3" noValidate>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="form-control">
                <label htmlFor={idOf("frequency")} className="label-text font-medium mb-1">Repeats</label>
                <select id={idOf("frequency")} className="select select-bordered" value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })}>
                  <option value="Weekly">Weekly</option>
                  <option value="Monthly">Monthly</option>
                </select>
              </div>
              <div className="form-control">
                <label htmlFor={idOf("interval")} className="label-text font-medium mb-1">Every (weeks or months)</label>
                <input {...field("interval")} type="number" min="1" max="12" className={`input input-bordered ${errors.interval ? "input-error" : ""}`} value={form.interval} onChange={(e) => setForm({ ...form, interval: e.target.value })} />
                {fieldError("interval")}
              </div>
              {form.frequency === "Monthly" ? (
                <div className="form-control">
                  <label htmlFor={idOf("nth")} className="label-text font-medium mb-1">On</label>
                  <select id={idOf("nth")} className="select select-bordered" value={form.nth} onChange={(e) => setForm({ ...form, nth: e.target.value })}>
                    {NTH_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </div>
              ) : null}
            </div>

            {form.frequency === "Weekly" ? (
              <fieldset>
                <legend className="label-text font-medium mb-1">Days</legend>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAYS.map((day) => (
                    <label key={day.value} className="label cursor-pointer gap-2 border border-base-300 rounded-btn px-3 py-1">
                      <input type="checkbox" className="checkbox checkbox-sm" checked={form.days.includes(day.value)} onChange={() => toggleDay(day.value)} />
                      <span className="label-text">{day.label}</span>
                    </label>
                  ))}
                </div>
                {errors.days ? <p className="text-sm text-error mt-1">{errors.days}</p> : null}
              </fieldset>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-3 items-end">
              <div className="form-control">
                <label htmlFor={idOf("endMode")} className="label-text font-medium mb-1">Ends</label>
                <select id={idOf("endMode")} className="select select-bordered" value={form.endMode} onChange={(e) => setForm({ ...form, endMode: e.target.value })}>
                  <option value="count">After a number of dates</option>
                  <option value="until">On a date</option>
                  <option value="year">After one year</option>
                </select>
              </div>
              {form.endMode === "count" ? (
                <div className="form-control">
                  <label htmlFor={idOf("count")} className="label-text font-medium mb-1">Number of dates</label>
                  <input {...field("count")} type="number" min="1" max="260" className={`input input-bordered ${errors.count ? "input-error" : ""}`} value={form.count} onChange={(e) => setForm({ ...form, count: e.target.value })} />
                  {fieldError("count")}
                </div>
              ) : null}
              {form.endMode === "until" ? (
                <div className="form-control">
                  <label htmlFor={idOf("until")} className="label-text font-medium mb-1">Last date</label>
                  <input {...field("until")} type="date" className={`input input-bordered ${errors.until ? "input-error" : ""}`} value={form.until} onChange={(e) => setForm({ ...form, until: e.target.value })} />
                  {fieldError("until")}
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{rule ? "Update schedule" : "Make it repeat"}</button>
              {rule ? <button type="button" className="btn btn-ghost btn-sm text-error" disabled={busy} onClick={() => run(() => clearRecurrence({ eventId }))}>Stop repeating</button> : null}
            </div>
          </form>
        ) : null}

        <div aria-live="polite">{message ? <div role="alert" className="alert alert-error"><span>{message}</span></div> : null}</div>

        {occurrences.length > 0 ? (
          <ul className="divide-y divide-base-300">
            {occurrences.map((item) => (
              <li key={item.id} className="py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={item.cancelled ? "line-through text-base-content/50" : ""}>
                    {formatEventWhen(item.startTime) || item.startTime}
                    {item.capacityOverride != null ? <span className="text-xs text-base-content/60"> · capacity {item.capacityOverride}</span> : null}
                  </span>
                  <span className="flex items-center gap-2">
                    {item.cancelled ? <span className="badge badge-error">Cancelled</span> : item.modified ? <span className="badge badge-warning">Changed</span> : null}
                    {canManage && !item.cancelled ? (
                      <>
                        <button type="button" className="btn btn-xs btn-outline" disabled={busy} onClick={() => setEditing({ id: item.id, start: inputTime(item.startTime), end: inputTime(item.endTime), capacity: item.capacityOverride ?? "" })}>Edit</button>
                        <button type="button" className="btn btn-xs btn-ghost text-error" disabled={busy} onClick={() => run(() => cancelOccurrence({ eventId, occurrenceId: item.id }))}>Cancel date</button>
                      </>
                    ) : null}
                  </span>
                </div>
                {editing?.id === item.id ? (
                  <div className="mt-2 grid gap-2 sm:grid-cols-4 items-end">
                    <label className="form-control"><span className="label-text mb-1">Starts</span><input type="datetime-local" className="input input-bordered input-sm" value={editing.start} onChange={(e) => setEditing({ ...editing, start: e.target.value })} /></label>
                    <label className="form-control"><span className="label-text mb-1">Ends</span><input type="datetime-local" className="input input-bordered input-sm" value={editing.end} onChange={(e) => setEditing({ ...editing, end: e.target.value })} /></label>
                    <label className="form-control"><span className="label-text mb-1">Capacity (blank = event&apos;s)</span><input type="number" min="0" className="input input-bordered input-sm" value={editing.capacity} onChange={(e) => setEditing({ ...editing, capacity: e.target.value })} /></label>
                    <span className="flex gap-2">
                      <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={saveEdit}>Save</button>
                      <button type="button" className="btn btn-sm btn-ghost" onClick={() => setEditing(null)}>Close</button>
                    </span>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  )
}
