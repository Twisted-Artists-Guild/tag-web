/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/

import Link from "next/link"
import { useRouter } from "next/router"
import { useSession } from "next-auth/react"
import { useId, useState } from "react"
import { formatPrice } from "@/utils/event-ticket-types"
import { addTicketToCart, describeTierForBuyer, maxQuantityFor, validateSelection } from "@/utils/event-tickets"

// Choose tickets for a public event and put them in the cart. Free tickets are taken at checkout; paid ones are paid for there.
export default function TicketPurchasePanel({ types, dates, dated }) {
  const uid = useId()
  const idOf = (name) => `${uid}-${name}`
  const router = useRouter()
  const { data: session } = useSession()
  const [selection, setSelection] = useState({ typeId: "", quantity: "1", occurrenceId: "" })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState({ tone: "", text: "" })

  const signInHref = `/api/auth/signin?callbackUrl=${encodeURIComponent(router.asPath || "/")}`
  const chosen = types.find((type) => String(type.id) === String(selection.typeId))
  const anyBuyable = types.some((type) => describeTierForBuyer(type).buyable)

  const change = (name, value) => {
    setSelection((previous) => ({ ...previous, [name]: value }))
    setErrors((previous) => ({ ...previous, [name]: undefined, typeId: name === "typeId" ? undefined : previous.typeId }))
    setResult({ tone: "", text: "" })
  }

  const submit = async (e) => {
    e.preventDefault()
    const found = validateSelection({ selection, types, dated })
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setBusy(true)
    const response = await addTicketToCart({ selection })
    setBusy(false)
    setResult(response.ok ? { tone: "success", text: "Added to your tickets." } : { tone: "error", text: response.message })
  }

  if (types.length === 0) {
    return (
      <section className="card bg-base-100 border border-base-300 shadow" aria-labelledby={idOf("heading")}>
        <div className="card-body"><h2 id={idOf("heading")} className="text-xl font-bold">Tickets</h2><p className="text-base-content/70">Tickets are not on sale for this event.</p></div>
      </section>
    )
  }

  return (
    <section className="card bg-base-100 border border-base-300 shadow" aria-labelledby={idOf("heading")}>
      <div className="card-body gap-4">
        <h2 id={idOf("heading")} className="text-xl font-bold">Tickets</h2>
        <ul className="divide-y divide-base-300">
          {types.map((type) => {
            const info = describeTierForBuyer(type)
            return (
              <li key={type.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-medium">{type.name}</span> · {formatPrice(type.priceCents)}
                  {type.description ? <span className="block text-sm text-base-content/70">{type.description}</span> : null}
                </span>
                <span className={`badge ${info.buyable ? "badge-success" : "badge-neutral"}`}>{info.note}</span>
              </li>
            )
          })}
        </ul>

        {!anyBuyable ? <p className="text-sm text-base-content/70">There is nothing to get online right now.</p> : !session?.user ? (
          <p className="text-sm">
            <Link href={signInHref} className="link link-primary">Sign in</Link> to get tickets.
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-3" noValidate>
            <div className="grid gap-3 sm:grid-cols-3">
              {dated ? (
                <div className="form-control sm:col-span-3">
                  <label htmlFor={idOf("date")} className="label-text font-medium mb-1">Date</label>
                  <select id={idOf("date")} className={`select select-bordered ${errors.occurrenceId ? "select-error" : ""}`} value={selection.occurrenceId} onChange={(e) => change("occurrenceId", e.target.value)} aria-invalid={errors.occurrenceId ? "true" : "false"} aria-describedby={errors.occurrenceId ? idOf("date-error") : undefined}>
                    <option value="">Choose a date…</option>
                    {dates.map((date) => <option key={date.id} value={date.id}>{date.label}</option>)}
                  </select>
                  {errors.occurrenceId ? <p id={idOf("date-error")} className="text-sm text-error mt-1">{errors.occurrenceId}</p> : null}
                </div>
              ) : null}
              <div className="form-control sm:col-span-2">
                <label htmlFor={idOf("type")} className="label-text font-medium mb-1">Ticket</label>
                <select id={idOf("type")} className={`select select-bordered ${errors.typeId ? "select-error" : ""}`} value={selection.typeId} onChange={(e) => change("typeId", e.target.value)} aria-invalid={errors.typeId ? "true" : "false"} aria-describedby={errors.typeId ? idOf("type-error") : undefined}>
                  <option value="">Choose a ticket…</option>
                  {types.map((type) => <option key={type.id} value={type.id} disabled={!describeTierForBuyer(type).buyable}>{type.name} ({describeTierForBuyer(type).note})</option>)}
                </select>
                {errors.typeId ? <p id={idOf("type-error")} className="text-sm text-error mt-1">{errors.typeId}</p> : null}
              </div>
              <div className="form-control">
                <label htmlFor={idOf("quantity")} className="label-text font-medium mb-1">How many</label>
                <input id={idOf("quantity")} type="number" min="1" max={chosen ? maxQuantityFor(chosen) || 1 : undefined} className={`input input-bordered ${errors.quantity ? "input-error" : ""}`} value={selection.quantity} onChange={(e) => change("quantity", e.target.value)} aria-invalid={errors.quantity ? "true" : "false"} aria-describedby={errors.quantity ? idOf("quantity-error") : undefined} />
                {errors.quantity ? <p id={idOf("quantity-error")} className="text-sm text-error mt-1">{errors.quantity}</p> : null}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>Add to my tickets</button>
              <Link href="/checkout/tickets" className="btn btn-ghost btn-sm">Review and get my tickets</Link>
            </div>
          </form>
        )}

        <div aria-live="polite">
          {result.text ? <div role={result.tone === "error" ? "alert" : "status"} className={`alert ${result.tone === "error" ? "alert-error" : "alert-success"}`}><span>{result.text}</span></div> : null}
        </div>
      </div>
    </section>
  )
}
