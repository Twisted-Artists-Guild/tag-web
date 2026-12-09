import { getServerSession } from "next-auth/next"
import Link from "next/link"
import TagSEO from "@/components/TagSEO"
import ArtistContextNav from "@/components/portal/ArtistContextNav"
import VenueEventForm from "@/components/venues/VenueEventForm"
import EventHostsPanel from "@/components/venues/EventHostsPanel"
import EventAnalyticsPanel from "@/components/venues/EventAnalyticsPanel"
import EventRecurrencePanel from "@/components/venues/EventRecurrencePanel"
import EventTicketTypesPanel from "@/components/venues/EventTicketTypesPanel"
import serverFetch from "@/libs/serverFetch"
import { authOptions } from "@/pages/api/auth/[...nextauth]"
import { loadManagedArtist } from "@/utils/artist-events"
import { normalizeEvent } from "@/utils/venue-events"
import { fetchJsonWithSession } from "@/utils/venue-form"

// Create an event for the artist (/events/new) or edit one (/events/<id>). An event of another artist is treated as missing.
export default function ArtistEventPage({ artist, event, notice }) {
  const pageMetaData = {
    title: event ? "Edit Event" : "Create Event",
    description: "Create and manage an event you host.",
    keywords: "artist, portal, events",
    robots: "no-index, no-follow",
  }

  return (
    <div className="min-h-screen bg-base-200 p-4 md:p-8">
      <TagSEO metadataProp={pageMetaData} canonicalSlug={`portal/artist/${artist.slug}/events/${event ? event.id : "new"}`} />
      <ArtistContextNav />
      <div className="mx-auto max-w-3xl space-y-6 mt-4">
        <VenueEventForm key={event ? event.id : "new"} artist={artist} event={event} notice={notice} />
        {event ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-box border border-base-300 bg-base-100 p-4">
            <p className="text-sm text-base-content/70">At the door? Scan tickets with a phone. Anyone with the Check-in role or above can open it.</p>
            <Link href={`/check-in/${event.id}`} className="btn btn-sm btn-primary">Open the check-in scanner</Link>
          </div>
        ) : null}
        {event ? <EventTicketTypesPanel eventId={event.id} eventEnd={String(event.endTime || "").slice(0, 16)} /> : null}
        {event ? <EventRecurrencePanel eventId={event.id} startTime={event.startTime} /> : null}
        {event ? <EventHostsPanel eventId={event.id} /> : null}
        {event ? <EventAnalyticsPanel eventId={event.id} /> : null}
      </div>
    </div>
  )
}

export async function getServerSideProps(context) {
  const session = await getServerSession(context.req, context.res, authOptions)
  if (!session?.user) {
    return { redirect: { destination: `/api/auth/signin?callbackUrl=${encodeURIComponent(context.resolvedUrl || "/portal/artist")}`, permanent: false } }
  }

  const loaded = await loadManagedArtist({ req: context.req, slug: context.params?.slug, fetchApi: serverFetch })
  if (loaded.notFound) return { notFound: true }

  const { artist } = loaded
  const rawId = String(context.params?.eventId || "")
  const notice = ["created", "published"].includes(String(context.query?.notice)) ? String(context.query.notice) : null
  if (rawId === "new") return { props: { artist, event: null, notice: null } }

  const eventId = Number(rawId)
  if (!Number.isInteger(eventId) || eventId <= 0) return { notFound: true }

  const raw = await fetchJsonWithSession({ req: context.req, path: `/event/${eventId}`, fetchApi: serverFetch })
  if (!raw) return { notFound: true }

  const event = normalizeEvent(raw)
  if (event.artistId !== artist.id || !event.canManage) return { notFound: true }
  return { props: { artist, event, notice } }
}
