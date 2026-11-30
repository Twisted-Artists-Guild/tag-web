/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/

import { useEffect, useId, useState } from "react"
import {
  MAX_PER_ORDER_LIMIT,
  TICKET_TEMPLATES,
  addTicketType,
  deleteTicketType,
  emptyTicketForm,
  formatPrice,
  loadTicketTypes,
  projectCapacity,
  ticketToForm,
  updateTicketType,
  validateTicketForm,
} from "@/utils/event-ticket-types"

// The ticket tiers of an event and how they share its capacity. Anyone involved can see them; Admins and the owner can change them.
export default function EventTicketTypesPanel({ eventId, eventEnd }) {
  const uid = useId()
  const idOf = (name) => `${uid}-${name}`
  const [state, setState] = useState({ loading: true, error: "", data: null })
  const [form, setForm] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")

  useEffect(() => {
    let cancelled = false
    loadTicketTypes({ eventId }).then((result) => {
      if (!cancelled) setState(result.ok ? { loading: false, error: "", data: result.data } : { loading: false, error: result.message, data: null })
    })
    return () => {
      cancelled = true
    }
  }, [eventId])

  const run = async (action) => {
    setBusy(true)
    setMessage("")
    const result = await action()
    if (!result.ok) {
      setBusy(false)
      setMessage(result.message)
      return false
    }
    const fresh = await loadTicketTypes({ eventId })
    if (fresh.ok) setState({ loading: false, error: "", data: fresh.data })
    setBusy(false)
    return true
  }

  if (state.loading) return <div className="card bg-base-100 border border-base-300 shadow"><div className="card-body"><span className="loading loading-spinner loading-sm" aria-label="Loading tickets" /></div></div>
  if (!state.data) return <div role="alert" className="alert alert-error">{state.error}</div>

  const { canManage, capacity, allocated, unallocated, types } = state.data
  const others = types.filter((type) => type.id !== editingId)
  const projection = form ? projectCapacity({ form, others, capacity }) : null
  const set = (name, value) => {
    setForm((previous) => ({ ...previous, [name]: value }))
    setErrors((previous) => ({ ...previous, [name]: undefined }))
  }
  const open = (next, id = null) => {
    setForm(next)
    setEditingId(id)
    setErrors({})
    setMessage("")
  }
  const field = (name) => ({ id: idOf(name), "aria-invalid": errors[name] ? "true" : "false", "aria-describedby": errors[name] ? idOf(`${name}-error`) : undefined })
  const fieldError = (name) => (errors[name] ? <p id={idOf(`${name}-error`)} className="text-sm text-error mt-1">{errors[name]}</p> : null)
  const inputClass = (name) => `input input-bordered w-full ${errors[name] ? "input-error" : ""}`

  const submit = async (e) => {
    e.preventDefault()
    const found = validateTicketForm(form, { others, capacity, eventEnd })
    setErrors(found)
    if (Object.keys(found).length > 0) return
    const done = await run(() => (editingId ? updateTicketType({ eventId, typeId: editingId, form }) : addTicketType({ eventId, form })))
    if (done) setForm(null)
  }

  return (
    <section className="card bg-base-100 border border-base-300 shadow" aria-labelledby={idOf("heading")}>
      <div className="card-body gap-4">
        <div>
          <h2 id={idOf("heading")} className="text-xl font-bold">Tickets</h2>
          <p className="text-sm text-base-content/70">
            {capacity > 0 ? `Capacity ${capacity}. ${allocated} handed out to tiers, ${unallocated} left to give.` : "Set the event's capacity above to plan tickets by percentage."}
          </p>
        </div>

        {types.length > 0 ? (
          <ul className="divide-y divide-base-300">
            {types.map((type) => (
              <li key={type.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-medium">{type.name}</span> · {formatPrice(type.priceCents)}
                  <span className="text-xs text-base-content/60"> · {type.sold} sold of {type.allocation}{type.percent != null ? ` (${type.percent}%)` : ""}</span>
                  {type.description ? <span className="block text-sm text-base-content/70">{type.description}</span> : null}
                </span>
                <span className="flex items-center gap-2">
                  {type.visibility === "Hidden" ? <span className="badge badge-ghost">Hidden</span> : null}
                  <span className={`badge ${type.onSale ? "badge-success" : "badge-neutral"}`}>{type.onSale ? "On sale" : "Not on sale"}</span>
                  {canManage ? (
                    <>
                      <button type="button" className="btn btn-xs btn-outline" disabled={busy} onClick={() => open(ticketToForm(type), type.id)}>Edit</button>
                      <button type="button" className="btn btn-xs btn-ghost text-error" disabled={busy || type.sold > 0} title={type.sold > 0 ? "Tickets have been sold, so it can't be deleted." : undefined} onClick={() => run(() => deleteTicketType({ eventId, typeId: type.id }))}>Delete</button>
                    </>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-base-content/70">No ticket types yet.</p>}

        {canManage && !form ? (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => open(emptyTicketForm())}>Add a ticket type</button>
            <label className="sr-only" htmlFor={idOf("template")}>Start from a template</label>
            <select id={idOf("template")} className="select select-bordered select-sm" value="" disabled={busy} onChange={(e) => { const found = TICKET_TEMPLATES.find((item) => item.name === e.target.value); if (found) open(emptyTicketForm(found)) }}>
              <option value="">Start from a template…</option>
              {TICKET_TEMPLATES.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
            </select>
          </div>
        ) : null}

        {canManage && form ? (
          <form onSubmit={submit} className="space-y-3 border border-base-300 rounded-box p-4" noValidate>
            <h3 className="font-semibold">{editingId ? "Edit ticket type" : "New ticket type"}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="form-control">
                <label htmlFor={idOf("name")} className="label-text font-medium mb-1">Name</label>
                <input {...field("name")} className={inputClass("name")} value={form.name} onChange={(e) => set("name", e.target.value)} />
                {fieldError("name")}
              </div>
              <div className="form-control">
                <label htmlFor={idOf("price")} className="label-text font-medium mb-1">Price ($)</label>
                <input {...field("price")} type="number" min="0" step="0.01" inputMode="decimal" className={inputClass("price")} value={form.price} onChange={(e) => set("price", e.target.value)} />
                <p className="text-xs text-base-content/60 mt-1">Leave blank if free.</p>
                {fieldError("price")}
              </div>
            </div>
            <div className="form-control">
              <label htmlFor={idOf("description")} className="label-text font-medium mb-1">Description</label>
              <input {...field("description")} className={inputClass("description")} value={form.description} onChange={(e) => set("description", e.target.value)} />
              {fieldError("description")}
            </div>

            <fieldset className="grid gap-3 sm:grid-cols-3 items-end">
              <legend className="label-text font-medium mb-1">How many tickets</legend>
              <div className="form-control">
                <label htmlFor={idOf("allocation")} className="label-text mb-1">Given as</label>
                <select id={idOf("allocation")} className="select select-bordered" value={form.allocation} onChange={(e) => set("allocation", e.target.value)}>
                  <option value="quantity">A number of tickets</option>
                  <option value="percent">A percentage of capacity</option>
                </select>
              </div>
              {form.allocation === "percent" ? (
                <div className="form-control">
                  <label htmlFor={idOf("percent")} className="label-text mb-1">Percent</label>
                  <input {...field("percent")} type="number" min="1" max="100" className={inputClass("percent")} value={form.percent} onChange={(e) => set("percent", e.target.value)} />
                  {fieldError("percent")}
                </div>
              ) : (
                <div className="form-control">
                  <label htmlFor={idOf("quantity")} className="label-text mb-1">Tickets</label>
                  <input {...field("quantity")} type="number" min="0" className={inputClass("quantity")} value={form.quantity} onChange={(e) => set("quantity", e.target.value)} />
                  {fieldError("quantity")}
                </div>
              )}
              <p className="text-sm text-base-content/70" aria-live="polite">
                {projection && capacity > 0 ? (projection.over ? `Over by ${projection.allocated - capacity}.` : `${projection.remaining} of ${capacity} left after this tier.`) : "No capacity set."}
              </p>
            </fieldset>

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="form-control">
                <label htmlFor={idOf("salesStart")} className="label-text font-medium mb-1">Sales start</label>
                <input {...field("salesStart")} type="datetime-local" className={inputClass("salesStart")} value={form.salesStart} onChange={(e) => set("salesStart", e.target.value)} />
                {fieldError("salesStart")}
              </div>
              <div className="form-control">
                <label htmlFor={idOf("salesEnd")} className="label-text font-medium mb-1">Sales end</label>
                <input {...field("salesEnd")} type="datetime-local" className={inputClass("salesEnd")} value={form.salesEnd} onChange={(e) => set("salesEnd", e.target.value)} />
                {fieldError("salesEnd")}
              </div>
              <div className="form-control">
                <label htmlFor={idOf("maxPerOrder")} className="label-text font-medium mb-1">Most per order</label>
                <input {...field("maxPerOrder")} type="number" min="1" max={MAX_PER_ORDER_LIMIT} className={inputClass("maxPerOrder")} value={form.maxPerOrder} onChange={(e) => set("maxPerOrder", e.target.value)} />
                {fieldError("maxPerOrder")}
              </div>
              <div className="form-control">
                <label htmlFor={idOf("visibility")} className="label-text font-medium mb-1">Shown to</label>
                <select id={idOf("visibility")} className="select select-bordered" value={form.visibility} onChange={(e) => set("visibility", e.target.value)}>
                  <option value="Public">Everyone</option>
                  <option value="Hidden">Hosts only</option>
                </select>
              </div>
            </div>

            <div className="flex gap-2">
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{editingId ? "Save ticket type" : "Add ticket type"}</button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setForm(null)}>Cancel</button>
            </div>
          </form>
        ) : null}

        <div aria-live="polite">{message ? <div role="alert" className="alert alert-error"><span>{message}</span></div> : null}</div>
      </div>
    </section>
  )
}
