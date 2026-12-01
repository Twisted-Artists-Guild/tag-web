/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/

import { getServerSession } from "next-auth/next"
import Link from "next/link"
import TagSEO from "@/components/TagSEO"
import CheckInScanner from "@/components/events/CheckInScanner"
import serverFetch from "@/libs/serverFetch"
import { authOptions } from "@/pages/api/auth/[...nextauth]"
import { canCheckInWithRole } from "@/utils/check-in"
import { normalizeOccurrences } from "@/utils/event-recurrence"
import { selectableDates } from "@/utils/event-tickets"
import { formatEventWhen } from "@/utils/venue-page"
import { fetchJsonWithSession } from "@/utils/venue-form"

const pageMetaData = {
  title: "Check-in",
  description: "Check tickets in at the door.",
  keywords: "check-in, tickets",
  robots: "noindex, nofollow",
}

// The door scanner for one event. Open to anyone with the Check-in role or above on that event; the API decides on every scan.
export default function CheckInPage({ event, dates, dated }) {
  return (
    <div className="min-h-screen bg-base-200 p-4 md:p-8">
      <TagSEO metadataProp={pageMetaData} canonicalSlug={`check-in/${event.id}`} />
      <div className="mx-auto max-w-xl space-y-4">
        <div className="card bg-base-100 border border-base-300 shadow">
          <div className="card-body gap-1">
            <p className="text-xs uppercase tracking-widest text-base-content/50">Check-in</p>
            <h1 className="text-2xl font-bold">{event.title}</h1>
            <p className="text-base-content/70">{formatEventWhen(event.startTime) || ""}</p>
            <p className="text-sm text-base-content/60">Your role: {event.role}</p>
          </div>
        </div>
        <div className="card bg-base-100 border border-base-300 shadow">
          <div className="card-body">
            <CheckInScanner eventId={event.id} dates={dates} dated={dated} />
          </div>
        </div>
        <Link href="/" className="btn btn-ghost btn-sm">Back to the site</Link>
      </div>
    </div>
  )
}

export async function getServerSideProps(context) {
  const session = await getServerSession(context.req, context.res, authOptions)
  if (!session?.user) {
    return { redirect: { destination: `/api/auth/signin?callbackUrl=${encodeURIComponent(context.resolvedUrl || "/")}`, permanent: false } }
  }

  const id = Number(context.params?.eventId)
  if (!Number.isInteger(id) || id <= 0) return { notFound: true }

  const raw = await fetchJsonWithSession({ req: context.req, path: `/event/${id}`, fetchApi: serverFetch })
  if (!raw) return { notFound: true }

  const role = String(raw.myRole ?? raw.MyRole ?? "")
  if (!canCheckInWithRole(role)) return { notFound: true }

  const schedule = normalizeOccurrences(await fetchJsonWithSession({ req: context.req, path: `/event/${id}/occurrences`, fetchApi: serverFetch }))
  return {
    props: {
      event: {
        id,
        title: String(raw.title ?? raw.Title ?? "Event"),
        startTime: String(raw.startTime ?? raw.StartTime ?? ""),
        role,
      },
      dated: schedule.occurrences.length > 0,
      dates: selectableDates(schedule.occurrences),
    },
  }
}
