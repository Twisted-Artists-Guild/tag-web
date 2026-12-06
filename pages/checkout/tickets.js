/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/

import Link from "next/link"
import { useSession } from "next-auth/react"
import { useCallback, useEffect, useState } from "react"
import TagSEO from "@/components/TagSEO"
import TicketPaymentForm from "@/components/events/TicketPaymentForm"
import { formatPrice } from "@/utils/event-ticket-types"
import {
  canCheckout,
  cartNeedsPayment,
  formatCountdown,
  loadTicketCart,
  placeTicketOrder,
  releaseTicketHold,
  removeTicketFromCart,
  startTicketCheckout,
  ticketCartSummary,
} from "@/utils/event-tickets"
import { formatEventWhen } from "@/utils/venue-page"

const pageMetaData = {
  title: "Your tickets",
  description: "Review your tickets and get them.",
  keywords: "tickets, checkout",
  robots: "noindex, nofollow",
}

// Starting the page holds the tickets for 15 minutes so nobody else can take them while you decide. Free tickets are taken with one click;
// paid ones are paid by card first, and the server checks the payment before it issues them.
export default function TicketCheckoutPage() {
  const { status } = useSession()
  const [state, setState] = useState({ loading: true, error: "", lines: [], expiresAt: "", holdError: "" })
  const [now, setNow] = useState(() => new Date())
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)

  // Loads the ticket lines and holds them. Used on arrival and after a line is removed.
  const refresh = useCallback(async () => {
    const cart = await loadTicketCart()
    if (!cart.ok) return { loading: false, error: cart.message, lines: [], expiresAt: "", holdError: "" }
    const lines = cart.data.lines
    if (!canCheckout(lines)) {
      if (lines.length === 0) await releaseTicketHold()
      return { loading: false, error: "", lines, expiresAt: "", holdError: "" }
    }
    const hold = await startTicketCheckout()
    return {
      loading: false,
      error: "",
      lines,
      expiresAt: hold.ok ? String(hold.data?.expiresAt ?? hold.data?.ExpiresAt ?? "") : "",
      holdError: hold.ok ? "" : hold.message,
    }
  }, [])

  useEffect(() => {
    if (status !== "authenticated") return undefined
    let cancelled = false
    refresh().then((next) => {
      if (!cancelled) setState(next)
    })
    return () => {
      cancelled = true
    }
  }, [status, refresh])

  useEffect(() => {
    if (!state.expiresAt) return undefined
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [state.expiresAt])

  const reload = async () => {
    setBusy(true)
    setState(await refresh())
    setBusy(false)
  }

  const remove = async (line) => {
    setBusy(true)
    await removeTicketFromCart({ line })
    setState(await refresh())
    setBusy(false)
  }

  const place = async (paymentIntentId = "") => {
    setBusy(true)
    const result = await placeTicketOrder({ paymentIntentId })
    setBusy(false)
    if (result.ok) {
      setDone({
        count: Number(result.data?.ticketCount ?? result.data?.TicketCount) || 0,
        order: String(result.data?.orderNumber ?? result.data?.OrderNumber ?? ""),
        emailed: result.data?.emailed === true,
      })
    } else {
      // After a payment the money is taken even if getting the tickets failed; Stripe also tells the server, which finishes the order.
      const message = paymentIntentId ? `${result.message} Your payment went through, so your tickets will appear in My tickets shortly. Please don't pay again.` : result.message
      setState((previous) => ({ ...previous, holdError: message }))
    }
  }

  const paymentFailed = (message) => setState((previous) => ({ ...previous, holdError: message }))
  const needsPayment = cartNeedsPayment(state.lines)

  const countdown = formatCountdown(state.expiresAt, now)
  const expired = Boolean(state.expiresAt) && !countdown
  const summary = ticketCartSummary(state.lines)

  return (
    <div className="min-h-screen bg-base-200 p-4 md:p-8">
      <TagSEO metadataProp={pageMetaData} canonicalSlug="checkout/tickets" />
      <div className="mx-auto max-w-2xl">
        <section className="card bg-base-100 border border-base-300 shadow" aria-labelledby="ticket-checkout-heading">
          <div className="card-body gap-4">
            <h1 id="ticket-checkout-heading" className="text-2xl font-bold">Your tickets</h1>

            {status === "loading" || (status === "authenticated" && state.loading) ? <span className="loading loading-spinner loading-sm" aria-label="Loading your tickets" /> : null}
            {status === "unauthenticated" ? <p>Please <Link href="/api/auth/signin?callbackUrl=%2Fcheckout%2Ftickets" className="link link-primary">sign in</Link> to see your tickets.</p> : null}
            {state.error ? <div role="alert" className="alert alert-error"><span>{state.error}</span></div> : null}

            {done ? (
              <div role="status" className="alert alert-success items-start">
                <div>
                  <p className="font-medium">You&apos;re in! {done.count} ticket{done.count === 1 ? "" : "s"} confirmed{done.order ? ` (order ${done.order})` : ""}.</p>
                  <p className="text-sm">{done.emailed ? "We emailed your tickets with their QR codes." : "Your tickets and QR codes are in My tickets."}</p>
                  <Link href="/tickets" className="link link-primary text-sm mr-3">See my tickets</Link>
                  <Link href="/events" className="link link-primary text-sm">Find more events</Link>
                </div>
              </div>
            ) : null}

            {!done && status === "authenticated" && !state.loading && !state.error && state.lines.length === 0 ? <p className="text-base-content/70">You have no tickets in your cart.</p> : null}

            {!done && state.lines.length > 0 ? (
              <>
                <ul className="divide-y divide-base-300">
                  {state.lines.map((line) => (
                    <li key={`${line.typeId}-${line.occurrenceId}`} className="py-3 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        <span className="font-medium">{line.eventTitle || "Event"}</span> · {line.ticketName} × {line.quantity}
                        <span className="block text-sm text-base-content/70">{[formatEventWhen(line.startTime), line.venueName].filter(Boolean).join(" · ")}</span>
                        {!line.valid && line.problem ? <span className="block text-sm text-error">{line.problem}</span> : null}
                      </span>
                      <span className="flex items-center gap-2">
                        <span>{formatPrice(line.priceCents * line.quantity)}</span>
                        <button type="button" className="btn btn-xs btn-ghost text-error" disabled={busy} onClick={() => remove(line)}>Remove</button>
                      </span>
                    </li>
                  ))}
                </ul>

                <p className="font-medium">{summary.label}</p>
                <div aria-live="polite">
                  {countdown ? <p className="text-sm text-base-content/70">Your tickets are held for {countdown}.</p> : null}
                  {expired ? <p className="text-sm text-warning">Your hold ran out. Hold them again to continue.</p> : null}
                  {state.holdError ? <div role="alert" className="alert alert-error"><span>{state.holdError}</span></div> : null}
                </div>

                <div className="flex flex-wrap gap-2">
                  {canCheckout(state.lines) && !state.expiresAt || expired ? <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={reload}>Hold my tickets</button> : null}
                  {!needsPayment ? <button type="button" className="btn btn-primary btn-sm" disabled={busy || !canCheckout(state.lines)} onClick={() => place()}>Get my tickets</button> : null}
                </div>
                {needsPayment && state.expiresAt && !expired && canCheckout(state.lines) ? (
                  <TicketPaymentForm amountCents={summary.total} disabled={busy} onBusy={setBusy} onPaid={place} onError={paymentFailed} />
                ) : null}
              </>
            ) : null}
          </div>
        </section>
      </div>
    </div>
  )
}
