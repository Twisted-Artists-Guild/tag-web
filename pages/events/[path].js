/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/

import TagSEO from "@/components/TagSEO"
import TicketPurchasePanel from "@/components/events/TicketPurchasePanel"
import FavoriteButton from "@/components/favorites/FavoriteButton"
import serverFetch from "@/libs/serverFetch"
import { normalizeTicketTypes } from "@/utils/event-ticket-types"
import { normalizeOccurrences } from "@/utils/event-recurrence"
import { selectableDates } from "@/utils/event-tickets"
import { formatEventWhen } from "@/utils/venue-page"

// A public event: what it is, when and where, and its tickets. Drafts and events of unpublished venues are not found.
export default function PublicEventPage({ event, types, dates, dated }) {
  const pageMetaData = {
    title: event.title,
    description: event.description.slice(0, 160) || "An event on the Twisted Artists Guild.",
    keywords: "events, tickets",
    robots: "index, follow",
  }

  return (
    <div className="min-h-screen bg-base-200 p-4 md:p-8">
      <TagSEO metadataProp={pageMetaData} canonicalSlug={`events/${event.path}`} />
      <div className="mx-auto max-w-3xl space-y-6">
        <article className="card bg-base-100 border border-base-300 shadow">
          <div className="card-body gap-3">
            {event.venueName ? <p className="text-xs uppercase tracking-widest text-base-content/50">{event.venueName}</p> : null}
            <div className="flex items-start justify-between gap-2">
              <h1 className="text-3xl font-bold">{event.title}</h1>
              <FavoriteButton targetType="Event" targetId={event.id} label={event.title} />
            </div>
            <p className="text-base-content/80">{formatEventWhen(event.startTime) || "Date to be announced"}</p>
            {event.minimumAge > 0 ? <p className="text-sm text-base-content/70">Ages {event.minimumAge} and up</p> : null}
            {event.description ? <p className="whitespace-pre-line">{event.description}</p> : null}
          </div>
        </article>
        <TicketPurchasePanel types={types} dates={dates} dated={dated} />
      </div>
    </div>
  )
}

async function getJson(path) {
  try {
    const response = await serverFetch(path)
    return response.ok ? await response.json() : null
  } catch {
    return null
  }
}

export async function getServerSideProps({ params }) {
  const path = String(params?.path || "").trim().toLowerCase()
  if (!/^[a-z0-9][a-z0-9-]{0,254}$/.test(path)) return { notFound: true }

  const raw = await getJson(`/event/path/${encodeURIComponent(path)}`)
  const id = Number(raw?.eventID ?? raw?.EventID)
  if (!raw || !Number.isInteger(id) || id <= 0) return { notFound: true }

  const [typeData, dateData] = await Promise.all([getJson(`/event/${id}/ticket-types`), getJson(`/event/${id}/occurrences`)])
  const tickets = normalizeTicketTypes(typeData)
  const schedule = normalizeOccurrences(dateData)

  return {
    props: {
      event: {
        id,
        path,
        title: String(raw.title ?? raw.Title ?? "Event"),
        description: String(raw.description ?? raw.Description ?? ""),
        startTime: String(raw.startTime ?? raw.StartTime ?? ""),
        minimumAge: Number(raw.minimumAge ?? raw.MinimumAge) || 0,
        venueName: String(raw.venue?.name ?? raw.Venue?.Name ?? raw.venue?.Name ?? raw.Venue?.name ?? ""),
      },
      types: tickets.types,
      dated: schedule.occurrences.length > 0,
      dates: selectableDates(schedule.occurrences),
    },
  }
}
