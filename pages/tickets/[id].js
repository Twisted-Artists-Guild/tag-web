/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/

import Link from "next/link"
import { useRouter } from "next/router"
import { useSession } from "next-auth/react"
import { useEffect, useState } from "react"
import TagSEO from "@/components/TagSEO"
import { formatPrice } from "@/utils/event-ticket-types"
import { describeTicketWhen, loadMyTicket } from "@/utils/my-tickets"

const pageMetaData = {
  title: "Your ticket",
  description: "Your ticket and QR code.",
  keywords: "ticket, qr code",
  robots: "noindex, nofollow",
}

// One ticket, large, for the door. This is where event reminders link to. The QR code is drawn on the server for this user.
export default function TicketPage() {
  const router = useRouter()
  const { status } = useSession()
  const id = router.query.id
  const [state, setState] = useState({ loading: true, error: "", ticket: null })

  useEffect(() => {
    if (status !== "authenticated" || !router.isReady) return undefined
    let cancelled = false
    loadMyTicket({ id }).then((result) => {
      if (!cancelled) setState(result.ok ? { loading: false, error: "", ticket: result.data } : { loading: false, error: result.message, ticket: null })
    })
    return () => {
      cancelled = true
    }
  }, [status, id, router.isReady])

  const { ticket } = state
  const waiting = status === "loading" || !router.isReady || (status === "authenticated" && state.loading)

  return (
    <div className="min-h-screen bg-base-200 p-4 md:p-8">
      <TagSEO metadataProp={pageMetaData} canonicalSlug={`tickets/${typeof id === "string" ? id : ""}`} />
      <div className="mx-auto max-w-md space-y-4">
        {waiting ? <span className="loading loading-spinner loading-sm" aria-label="Loading your ticket" /> : null}
        {status === "unauthenticated" ? <p>Please <Link href={`/api/auth/signin?callbackUrl=${encodeURIComponent(`/tickets/${typeof id === "string" ? id : ""}`)}`} className="link link-primary">sign in</Link> to see your ticket.</p> : null}
        {state.error ? <div role="alert" className="alert alert-error"><span>{state.error}</span></div> : null}

        {ticket ? (
          <article className="card bg-base-100 border border-base-300 shadow" aria-labelledby="ticket-heading">
            <div className="card-body items-center text-center gap-3">
              <span className={`badge ${ticket.statusInfo.tone}`} title={ticket.statusInfo.hint}>{ticket.statusInfo.label}</span>
              <h1 id="ticket-heading" className="text-2xl font-bold">{ticket.eventTitle}</h1>
              <p>{describeTicketWhen(ticket)}</p>
              {ticket.venueName ? <p className="text-sm text-base-content/70">{ticket.venueName}</p> : null}
              {ticket.hasQr ? (
                // Drawn by the server for this signed-in user, so it is not a static asset for next/image to optimize.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/ticket-qr/${ticket.id}`} alt={`QR code for your ${ticket.ticketType} ticket to ${ticket.eventTitle}`} width={320} height={320} className="rounded-box border border-base-300 bg-white" />
              ) : <p className="text-sm text-base-content/70">{ticket.statusInfo.hint || "This ticket has no QR code."}</p>}
              <p className="text-sm">{ticket.ticketType} · {formatPrice(ticket.priceCents)}{ticket.attendeeName ? ` · ${ticket.attendeeName}` : ""}</p>
              {ticket.identifier ? <p className="text-xs text-base-content/60 break-all font-mono">{ticket.identifier}</p> : null}
              {ticket.eventPath ? <Link href={`/events/${ticket.eventPath}`} className="link link-primary text-sm">Event details</Link> : null}
            </div>
          </article>
        ) : null}

        <Link href="/tickets" className="btn btn-ghost btn-sm">All my tickets</Link>
      </div>
    </div>
  )
}
