import { getServerSession } from "next-auth/next"
import TagSEO from "@/components/TagSEO"
import ArtistContextNav from "@/components/portal/ArtistContextNav"
import VenueEventsPanel from "@/components/venues/VenueEventsPanel"
import serverFetch from "@/libs/serverFetch"
import { authOptions } from "@/pages/api/auth/[...nextauth]"
import { loadManagedArtist } from "@/utils/artist-events"

// The events an artist hosts. Anyone who is not one of the artist's users (or staff) gets a not-found page from the API's answer.
export default function ArtistEventsPage({ artist, events }) {
  const pageMetaData = {
    title: "Your events",
    description: "Create and manage the events you host.",
    keywords: "artist, portal, events",
    robots: "no-index, no-follow",
  }

  return (
    <div className="min-h-screen bg-base-200 p-4 md:p-8">
      <TagSEO metadataProp={pageMetaData} canonicalSlug={`portal/artist/${artist.slug}/events`} />
      <ArtistContextNav />
      <div className="mx-auto max-w-3xl space-y-6 mt-4">
        <p className="text-xs uppercase tracking-widest text-base-content/50">{artist.name}</p>
        <VenueEventsPanel artist={artist} initialEvents={events} />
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
  return { props: { artist: loaded.artist, events: loaded.events } }
}
