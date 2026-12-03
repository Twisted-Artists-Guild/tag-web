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
import { loadEventNotifications, markAllEventNotificationsRead } from "@/utils/event-notifications"

const pageMetaData = {
  title: "Event notifications",
  description: "Reminders and updates about your events and tickets.",
  keywords: "notifications, events, tickets",
  robots: "noindex, nofollow",
}

const when = (iso) => {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
}

// Everything the site has told you about your events: reminders (pinned until the event is over), ticket confirmations, changes
// and cancellations, each with a link to your ticket and, for reminders, directions to the venue.
export default function EventNotificationsPage() {
  const { status } = useSession()
  const [state, setState] = useState({ loading: true, error: "", items: [] })

  useEffect(() => {
    if (status !== "authenticated") return undefined
    let cancelled = false
    loadEventNotifications({ limit: 50 }).then(async (result) => {
      if (cancelled) return
      setState(result.ok ? { loading: false, error: "", items: result.data.items } : { loading: false, error: result.message, items: [] })
      if (result.ok && result.data.unreadCount > 0) await markAllEventNotificationsRead()
    })
    return () => {
      cancelled = true
    }
  }, [status])

  const waiting = status === "loading" || (status === "authenticated" && state.loading)

  return (
    <div className="min-h-screen bg-base-200 p-4 md:p-8">
      <TagSEO metadataProp={pageMetaData} canonicalSlug="notifications" />
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="text-3xl font-bold">Event notifications</h1>
        {waiting ? <span className="loading loading-spinner loading-sm" aria-label="Loading your notifications" /> : null}
        {status === "unauthenticated" ? <p>Please <Link href="/api/auth/signin?callbackUrl=%2Fnotifications" className="link link-primary">sign in</Link> to see your notifications.</p> : null}
        {state.error ? <div role="alert" className="alert alert-error"><span>{state.error}</span></div> : null}
        {status === "authenticated" && !state.loading && !state.error && state.items.length === 0 ? <p className="text-base-content/70">Nothing yet. Reminders appear here before your events.</p> : null}

        <ul className="space-y-3">
          {state.items.map((item) => (
            <li key={item.id} className={`card bg-base-100 border shadow ${item.pinned ? "border-primary" : "border-base-300"}`}>
              <div className="card-body gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {item.pinned ? <span className="badge badge-primary" title="Stays at the top until the event is over">Pinned</span> : null}
                  <span className="badge badge-ghost">{item.label}</span>
                  {item.highPriority ? <span className="sr-only">High priority</span> : null}
                  <span className="text-xs text-base-content/60">{when(item.createdAt)}</span>
                </div>
                <h2 className="font-bold">{item.title}</h2>
                <p className="whitespace-pre-line">{item.body}</p>
                <div className="flex flex-wrap gap-3 text-sm">
                  {item.href ? <Link href={item.href} className="link link-primary">{item.href.startsWith("/tickets/") ? "Open my ticket and QR code" : "Open"}</Link> : null}
                  {item.directionsUrl ? <a href={item.directionsUrl} target="_blank" rel="noopener noreferrer" className="link link-primary">Directions<span className="sr-only"> (opens in a new tab)</span></a> : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
        <p className="text-xs text-base-content/50">Reminders come 24 hours, 2 hours and 30 minutes before an event.</p>
      </div>
    </div>
  )
}
