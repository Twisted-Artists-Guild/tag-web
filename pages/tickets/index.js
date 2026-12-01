/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/

import Link from "next/link"
import { useSession } from "next-auth/react"
import { useEffect, useState } from "react"
import TagSEO from "@/components/TagSEO"
import { formatPrice } from "@/utils/event-ticket-types"
import { describeTicketWhen, loadMyTickets, splitMyTickets } from "@/utils/my-tickets"

const pageMetaData = {
  title: "My tickets",
  description: "Your tickets and QR codes for events.",
  keywords: "tickets, qr code",
  robots: "noindex, nofollow",
}

function TicketCard({ ticket, qrAvailable }) {
  const info = ticket.statusInfo
  return (
    <li className="card bg-base-100 border border-base-300 shadow">
      <div className="card-body gap-3 sm:flex-row sm:items-start">
        {ticket.hasQr && qrAvailable ? (
          // The code is drawn by the server for this signed-in user, so it is not a static asset for next/image to optimize.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/ticket-qr/${ticket.id}`} alt={`QR code for your ${ticket.ticketType} ticket to ${ticket.eventTitle}`} width={240} height={240} loading="lazy" className="rounded-box border border-base-300 bg-white self-center sm:self-start" />
        ) : null}
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold">
              {ticket.eventPath ? <Link href={`/events/${ticket.eventPath}`} className="link link-hover">{ticket.eventTitle}</Link> : ticket.eventTitle}
            </h3>
            <span className={`badge ${info.tone}`} title={info.hint}>{info.label}</span>
          </div>
          <p>{describeTicketWhen(ticket)}</p>
          {ticket.venueName ? <p className="text-sm text-base-content/70">{ticket.venueName}</p> : null}
          <p className="text-sm">{ticket.ticketType} · {formatPrice(ticket.priceCents)}{ticket.attendeeName ? ` · ${ticket.attendeeName}` : ""}</p>
          {ticket.identifier ? <p className="text-xs text-base-content/60 break-all font-mono">{ticket.identifier}</p> : null}
          {info.hint ? <p className="text-sm text-base-content/70">{info.hint}</p> : null}
          {ticket.hasQr && !qrAvailable ? <p className="text-sm text-warning">QR codes are being set up. Your ticket is confirmed; check back soon.</p> : null}
        </div>
      </div>
    </li>
  )
}

// Every ticket the signed-in user holds, with its QR code. The tickets and the codes come from the API; the code is drawn on the server.
export default function MyTicketsPage() {
  const { status } = useSession()
  const [state, setState] = useState({ loading: true, error: "", qrAvailable: false, tickets: [] })

  useEffect(() => {
    if (status !== "authenticated") return undefined
    let cancelled = false
    loadMyTickets().then((result) => {
      if (cancelled) return
      setState(result.ok ? { loading: false, error: "", qrAvailable: result.data.qrAvailable, tickets: result.data.tickets } : { loading: false, error: result.message, qrAvailable: false, tickets: [] })
    })
    return () => {
      cancelled = true
    }
  }, [status])

  const { upcoming, past } = splitMyTickets(state.tickets)
  const waiting = status === "loading" || (status === "authenticated" && state.loading)

  return (
    <div className="min-h-screen bg-base-200 p-4 md:p-8">
      <TagSEO metadataProp={pageMetaData} canonicalSlug="tickets" />
      <div className="mx-auto max-w-3xl space-y-6">
        <h1 className="text-3xl font-bold">My tickets</h1>
        {waiting ? <span className="loading loading-spinner loading-sm" aria-label="Loading your tickets" /> : null}
        {status === "unauthenticated" ? <p>Please <Link href="/api/auth/signin?callbackUrl=%2Ftickets" className="link link-primary">sign in</Link> to see your tickets.</p> : null}
        {state.error ? <div role="alert" className="alert alert-error"><span>{state.error}</span></div> : null}
        {status === "authenticated" && !state.loading && !state.error && state.tickets.length === 0 ? (
          <p className="text-base-content/70">You don&apos;t have any tickets yet. <Link href="/events" className="link link-primary">Find an event</Link>.</p>
        ) : null}

        {upcoming.length > 0 ? (
          <section aria-labelledby="upcoming-heading" className="space-y-3">
            <h2 id="upcoming-heading" className="text-xl font-semibold">Upcoming</h2>
            <ul className="space-y-3">{upcoming.map((ticket) => <TicketCard key={ticket.id} ticket={ticket} qrAvailable={state.qrAvailable} />)}</ul>
          </section>
        ) : null}
        {past.length > 0 ? (
          <section aria-labelledby="past-heading" className="space-y-3">
            <h2 id="past-heading" className="text-xl font-semibold">Past</h2>
            <ul className="space-y-3">{past.map((ticket) => <TicketCard key={ticket.id} ticket={ticket} qrAvailable={state.qrAvailable} />)}</ul>
          </section>
        ) : null}
      </div>
    </div>
  )
}
