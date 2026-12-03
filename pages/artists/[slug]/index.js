/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/

import Image from "next/image"
import { useSession } from "next-auth/react"
import { useState, useEffect, useMemo } from "react"
import dynamic from "next/dynamic"
import { SearchIcon } from "lucide-react"

import TagSEO from "@/components/TagSEO"
import { useAppContext } from "@/components/Context"
import ArtistCard from "@/components/cards/card_artist"
import ListingCardSmall from "@/components/cards/card_listing_small"
import ContactCard from "@/components/cards/card_contactList"
import DynamicComments, { CommentTargetType } from "@/components/social/DynamicComments"
import PageManagementPanel from "@/components/page-management-panel"
import { sanitizeDefaultHtml } from "@/components/security/sanitize"
import { pickContactCardData } from "@/utils/artistContactUtils"
import { getArtistRegions } from "@/utils/artist-regions"
import SendMessageButton from '@/components/messaging/SendMessageButton'
import serverFetch from "@/libs/serverFetch"
import EventDiscoveryList from "@/components/events/EventDiscoveryList"
import { EMPTY_FILTERS } from "@/utils/event-discovery"
import { useEntityImage } from "@/hooks/useEntityProfileImage"

const PhotoGallery = dynamic(() => import("@/components/cards/card_photoGallery"), { ssr: false })

function pickField(record, ...keys) {
  for (const key of keys) {
    const value = record?.[key]
    if (value !== undefined && value !== null) {
      return value
    }
  }

  return undefined
}

function stripHtmlTags(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function mapCreditsByPictureId(rows) {
  if (!Array.isArray(rows)) return {}
  return rows.reduce((acc, row) => {
    const pictureId = Number(row?.pictureID || row?.PictureID || row?.pictureId || row?.PictureId || 0)
    if (!pictureId) return acc

    const sourceCredits = Array.isArray(row?.credits) ? row.credits : Array.isArray(row?.Credits) ? row.Credits : []
    const credits = sourceCredits
      .map((entry) => ({
          role: entry?.role || entry?.Role || "Contributor",
          name: entry?.name || entry?.Name || "Unknown",
          url: entry?.url || entry?.Url || "",
          note: entry?.note || entry?.Note || "",
        }))
      .filter((entry) => String(entry?.name || "").trim() || String(entry?.note || "").trim())

    acc[pictureId] = credits
    return acc
  }, {})
}

const artistSections = [
  { id: "profile", label: "Profile" },
  { id: "gallery", label: "Gallery" },
  { id: "listings", label: "Art Listings" },
  { id: "events", label: "Events" },
  { id: "comments", label: "Comments & Feedback" },
]

const TopListingCard = ({ listing }) => {
  const listingId = listing.listingID || listing.listingid
  const coverImage = useEntityImage("listing", listingId, "cover")

  return (
    <ListingCardSmall
      listing={listing}
      image={coverImage || "/blank_image.png"}
      imageAlt={listing.coverPic?.altText || `${stripHtmlTags(listing.title) || "Listing"} cover picture`}
      textRenderMode="html"
    />
  )
}

const Artist = (props) => {
  const { data: session } = useSession()
  const { setPageSections } = useAppContext()

  const [searchTerm, setSearchTerm] = useState("")

  useEffect(() => {
    setPageSections(artistSections)
    return () => setPageSections([])
  }, [setPageSections])

  useEffect(() => {
      if (!props.artist) console.warn("Artist data failed to load.")
      //else console.log("Artist data loaded successfully:", props.artist)
  }, [props.artist])

  const pageMetaData = props.artist ? {
    title: stripHtmlTags(props.artist.title),
    description: stripHtmlTags(props.artist.byline),
    keywords: props.artist.seoTags,
    robots: "index, follow",
    author: stripHtmlTags(props.artist.title),
    viewport: "width=device-width, initial-scale=1.0",
    og: { title: stripHtmlTags(props.artist.title), description: stripHtmlTags(props.artist.byline) },
  } : {
    title: "Artist",
    description: "Loading artist details...",
    keywords: "",
    robots: "noindex, follow",
  }

  const artistForHtmlRender = useMemo(() => {
    if (!props.artist) {
      return null
    }

    const titleRichtext = pickField(props.artist, "titleRichtext", "TitleRichtext")
    const bylineRichtext = pickField(props.artist, "bylineRichtext", "BylineRichtext")
    const statementRichtext = pickField(props.artist, "statementRichtext", "StatementRichtext")
    const biographyRichtext = pickField(props.artist, "biographyRichtext", "BiographyRichtext")

    return {
      ...props.artist,
      title: titleRichtext || props.artist.title,
      byline: bylineRichtext || props.artist.byline,
      statement: statementRichtext || props.artist.statement,
      biography: biographyRichtext || props.artist.biography,
    }
  }, [props.artist])

  const artistRegions = useMemo(() => getArtistRegions(props.artist), [props.artist])

  const listings = useMemo(() => (props.listings || []).map((listing) => {
    const titleRichtext = pickField(listing, "titleRichtext", "TitleRichtext")
    const descriptionRichtext = pickField(listing, "descriptionRichtext", "DescriptionRichtext")
    const artistTitleRichtext = pickField(listing?.artist, "titleRichtext", "TitleRichtext")
    const artistBylineRichtext = pickField(listing?.artist, "bylineRichtext", "BylineRichtext")

    return {
      ...listing,
      title: titleRichtext || listing?.title,
      description: descriptionRichtext || listing?.description,
      artist: {
        ...(listing.artist || {}),
        title: artistTitleRichtext || listing?.artist?.title,
        byline: artistBylineRichtext || listing?.artist?.byline,
        path: listing?.artist?.path || props.slug,
      },
    }
  }), [props.listings, props.slug])

  const filteredListings = useMemo(() => {
    const keywords = [...new Set(searchTerm.toLowerCase().trim().split(/\s+/).filter(Boolean))]
    if (!keywords.length) return listings

    return listings
      .map((listing, index) => {
        const title = stripHtmlTags(listing.title).toLowerCase()
        const description = stripHtmlTags(listing.description || listing.byline).toLowerCase()
        const metadata = [
          listing.medium,
          listing.style,
          listing.artCategory?.category,
          ...(Array.isArray(listing.seoTags) ? listing.seoTags : [listing.seoTags]),
          ...(Array.isArray(listing.artForms) ? listing.artForms : []),
        ]
          .filter((value) => typeof value === "string")
          .map(stripHtmlTags)
          .join(" ")
          .toLowerCase()
        const content = `${title} ${description} ${metadata}`
        if (!keywords.every((keyword) => content.includes(keyword))) return null

        const score = keywords.reduce((total, keyword) => (
          total
          + (title.includes(keyword) ? 3 : 0)
          + (description.includes(keyword) ? 1 : 0)
          + (metadata.includes(keyword) ? 1 : 0)
        ), 0)

        return { listing, index, score }
      })
      .filter(Boolean)
      .sort((left, right) => right.score - left.score || left.index - right.index)
      .map(({ listing }) => listing)
  }, [listings, searchTerm])

  const galleryItems = useMemo(() => (
    props.artist?.gallery?.galleryItems ||
    props.artist?.gallery?.GalleryItems ||
    props.artist?.gallery?.items ||
    props.artist?.relatedGallery?.galleryItems ||
    props.artist?.relatedGallery?.GalleryItems ||
    []
  ), [props.artist])

  const relatedGalleryImages = useMemo(() => galleryItems
    .map((item, index) => {
      const pictureUrl = item?.picture?.url || item?.picture?.URL
      const pictureThumbUrl = item?.picture?.thumbnailURL || item?.picture?.thumbnailUrl || item?.picture?.ThumbnailURL || pictureUrl
      const videoThumbUrl = item?.video?.thumbnailURL || item?.video?.thumbnailUrl || item?.video?.ThumbnailURL || item?.video?.url || item?.video?.URL
      const videoPlaybackUrl = item?.video?.url || item?.video?.URL || ""
      const videoEmbedUrl = item?.video?.embedURL || item?.video?.embedUrl || item?.video?.EmbedURL || ""

      if (pictureUrl) {
        const pictureId = Number(
          item?.picture?.pictureID ||
          item?.picture?.PictureID ||
          item?.picture?.pictureId ||
          item?.picture?.PictureId ||
          item?.pictureID ||
          item?.PictureID ||
          0
        )
        const credits = pictureId > 0 ? (props.pictureCreditsById?.[pictureId] || []) : []
        return {
          key: `gallery-picture-${item?.galleryItemID || index}`,
          original: pictureThumbUrl,
          thumbnail: pictureThumbUrl,
          mediaType: "picture",
          sourceURL: pictureUrl,
          embedURL: item?.picture?.embedURL || item?.picture?.embedUrl || item?.picture?.EmbedURL || "",
          description: item?.captionOverride || item?.picture?.description || item?.picture?.title || "",
          byline: item?.picture?.byline || "",
          altText: item?.picture?.altText || item?.picture?.alttext || "",
          credits,
        }
      }

      if (videoThumbUrl || videoEmbedUrl) {
        return {
          key: `gallery-video-${item?.galleryItemID || index}`,
          original: videoThumbUrl,
          thumbnail: videoThumbUrl,
          mediaType: "video",
          sourceURL: videoPlaybackUrl,
          linkUrl: videoEmbedUrl || videoPlaybackUrl || null,
          embedURL: videoEmbedUrl,
          description: item?.captionOverride || item?.video?.description || item?.video?.title || "",
          byline: item?.video?.byline || "",
          altText: item?.captionOverride || item?.video?.title || "Gallery video",
        }
      }

      return null
    })
    .filter(Boolean), [galleryItems, props.pictureCreditsById])

  const hasGalleryItemsButNoMedia = galleryItems.length > 0 && relatedGalleryImages.length === 0

  return (
    
      <div className="mx-auto p-4 relative max-w-6xl bg-base-200 text-base-content">
        <TagSEO metadataProp={pageMetaData} canonicalSlug={`artists/${props.slug}`} />
        <PageManagementPanel entityType="artist" entity={props.artist} slug={props.slug} />

        {/* Cover Picture */}
        <div className="relative w-full h-60 md:h-96 overflow-hidden rounded-lg shadow-lg">
          <Image
            src={props.coverPic?.url || "/blank_image.png"}
            alt={props.coverPic?.altText || "Cover Picture"}
            layout="fill"
            style={{ objectFit: "cover" }}
            priority
          />
        </div>

        {!props.artist && (
          <p className="text-center text-base-content/60 mt-4">Loading artist details... Please wait.</p>
        )}

        {props.artist && (
          <>
            {/* Profile + Contact */}
            <div id="profile" className="mt-8 grid grid-cols-1 xl:grid-cols-3 gap-4 items-start">
              <div className="xl:col-span-2">
                <ArtistCard
                  showHeaderGallery={false}
                  showContentGallery={false}
                  showIdentityGlow={false}
                  textRenderMode="html"
                  artist={{
                    ...artistForHtmlRender,
                    profilePic: props.profilePic,
                    logoPic: props.logoPic || props.LogoPic || props.artist?.logoPic || props.artist?.LogoPic,
                    images: props.profilePic?.url ? [props.profilePic.url] : [],
                    path: props.slug,
                    since: artistForHtmlRender?.applied,
                    panelSize: "full",
                  }}
                />
              </div>
              <div id="social" className="xl:col-span-1">
                <ContactCard
                  displayName={props.artist?.title || "Artist"}
                  compact={true}
                  textRenderMode="html"
                  socials={props.contactCardData?.socials || []}
                  stores={props.contactCardData?.stores || []}
                  contactInfo={props.contactCardData?.contactInfo || {}}
                  contactsHref={`/artists/${props.slug}/contacts`}
                />
              </div>
            </div>

            {artistRegions.length > 0 && (
              <section id="regions" className="mt-6" aria-labelledby="artist-regions-heading">
                <h2 id="artist-regions-heading" className="text-lg font-semibold mb-2">Regions</h2>
                <ul className="flex flex-wrap gap-2">
                  {artistRegions.map((region) => (
                    <li key={region.regionID} className="badge badge-outline badge-lg">{region.name}</li>
                  ))}
                </ul>
              </section>
            )}

            {/* Artist Actions */}
            <div className="flex flex-wrap gap-3 mt-6">
              {/* Send Message Button */}
              {session?.user && session.user.id !== props.artist.userId && (
                <SendMessageButton
                  recipient={{
                    id: props.artist.userId || props.artist.userID,
                    name: props.artist.title,
                    image: props.profilePic?.url || '/images/default-avatar.png'
                  }}
                  className="btn-outline"
                />
              )}
            </div>

            {/* Gallery */}
            <div id="gallery" className="mt-12">
              <h2 className="text-2xl font-bold mb-4 border-b pb-2 text-primary">Gallery</h2>
              {relatedGalleryImages.length > 0 ? (
                <div className="w-full">
                  <PhotoGallery
                    images={relatedGalleryImages}
                    mode="standalone"
                    navigationMode="manual"
                    imageEffect="landscape"
                    showThumbnails={relatedGalleryImages.length > 1}
                    showContentWarnings={false}
                  />
                </div>
              ) : (
                <div className="rounded-box border border-base-300 bg-base-100 min-h-65 p-6 flex flex-col justify-center">
                  <h3 className="text-base font-semibold text-base-content">Gallery unavailable</h3>
                  <p className="text-sm text-base-content/70 mt-2">
                    {hasGalleryItemsButNoMedia
                      ? "Gallery items were found, but none include renderable image/video URLs."
                      : "No gallery media is available for this artist yet."}
                  </p>
                </div>
              )}
            </div>

            {/* Artist Statement */}
            <div id="statement" className="mt-12 prose max-w-none bg-base-100 p-6 shadow-lg">
              <h2 className="text-2xl font-bold mb-4 border-b pb-2 text-primary">Artist Statement</h2>
              <div
                dangerouslySetInnerHTML={{
                  __html: sanitizeDefaultHtml(artistForHtmlRender?.statement || "No statement available."),
                }}
              />
            </div>

            {/* Listings */}
            <div id="listings" className="mt-12">
              <h2 className="text-2xl font-bold mb-4 border-b pb-2 text-primary">Top Listings</h2>
              {listings.length > 0 && (
                <div role="search" aria-label="Search loaded listings" className="mb-6 space-y-2">
                  <label htmlFor="top-listings-search" className="block text-sm font-medium">
                    Search these listings
                  </label>
                  <div className="flex items-center gap-2">
                    <div className="relative min-w-0 flex-1">
                      <SearchIcon aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-base-content/60" />
                      <input
                        id="top-listings-search"
                        type="search"
                        placeholder="Title, description, medium, or tags"
                        className="input input-bordered w-full pl-10"
                        value={searchTerm}
                        onChange={(event) => setSearchTerm(event.target.value)}
                        aria-describedby="top-listings-search-help top-listings-search-status"
                      />
                    </div>
                    {searchTerm && (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSearchTerm("")}>
                        Clear
                      </button>
                    )}
                  </div>
                  <p id="top-listings-search-help" className="text-xs text-base-content/60">
                    Search only the loaded listings. All keywords must match; title matches count most.
                  </p>
                  <p id="top-listings-search-status" role="status" className="text-sm text-base-content/70">
                    {filteredListings.length} of {listings.length} listings
                  </p>
                </div>
              )}
              {listings.length > 0 ? (
                filteredListings.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredListings.map((listing) => (
                      <TopListingCard
                        key={listing.listingID || listing.listingid || listing.path}
                        listing={listing}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-base-content/60">No listings match your search.</p>
                )
              ) : (
                <p className="text-base-content/60">No listings available for this artist.</p>
              )}
            </div>

            {/* Events */}
            {props.artist?.artistID || props.artist?.artistid ? (
              <div id="events" className="mt-12">
                <h2 className="text-2xl font-bold mb-4 border-b pb-2 text-primary">Upcoming Events</h2>
                <EventDiscoveryList
                  filters={EMPTY_FILTERS}
                  showFilters={false}
                  artistId={props.artist.artistID || props.artist.artistid}
                  pageSize={6}
                  emptyText="No upcoming events for this artist."
                />
              </div>
            ) : null}

            {/* Comments */}
            <div id="comments" className="mt-12 mb-8">
              <h2 className="text-2xl font-bold mb-4 border-b pb-2 text-primary">Comments & Feedback</h2>
              <div className="card bg-base-100 shadow-lg p-6">
                {props.artist?.artistid || props.artist?.artistID ? (
                  <DynamicComments
                    targetId={props.artist.artistid || props.artist.artistID}
                    targetType={CommentTargetType.ARTIST}
                    allowMedia={true}
                    enabled={true}
                  />
                ) : (
                  <div className="alert alert-warning">
                    <span>Unable to load comments.</span>
                  </div>
                )}
              </div>
            </div>

          </>
        )}
      </div>
    
  )
}

Artist.getInitialProps = async (context) => {
  const { slug } = context.query
  
  const defaultPic = {
    picturenum: 1,
    context: "artists",
    slug: "default",
    metadata: "default",
    title: "default",
    alttext: "default",
    url: "/blank_image.png",
  }
  const getRandomCount = () => Math.floor(Math.random() * 1000) + 1

  if (process.env.DEBUG === "true") {
    console.group(`Artist Slug Page (${slug}) - Data Fetch`)
  }

  const fetchData = async (path, defaultData) => {
    try {
      const res = await serverFetch(path)
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`)
      const data = await res.json()
      if (process.env.DEBUG === "true") console.log("Response data structure:", Object.keys(data))
      return data
    } catch (error) {
      console.error(`Error fetching ${path}:`, error)
      return defaultData
    }
  }

  const artistData = await fetchData(`/artist/${slug}/profile`, {
    artist: null,
    profilePic: defaultPic,
    coverPic: defaultPic,
    listings: [],
    links: [],
  })
console.log("Fetched artist data:", artistData);
  const artistGalleryData = await fetchData(`/artist/${slug}`, null)
  if (artistData?.artist && artistGalleryData?.gallery) {
    artistData.artist.gallery = artistGalleryData.gallery
  }

  const galleryItems =
    artistData?.artist?.gallery?.galleryItems ||
    artistData?.artist?.gallery?.GalleryItems ||
    []
  const pictureIds = galleryItems
    .map((item) => Number(
      item?.picture?.pictureID ||
      item?.picture?.PictureID ||
      item?.picture?.pictureId ||
      item?.picture?.PictureId ||
      item?.pictureID ||
      item?.PictureID ||
      0
    ))
    .filter((id) => Number.isInteger(id) && id > 0)

  const pictureCreditsById = pictureIds.length
    ? mapCreditsByPictureId(
        await fetchData(
          `/picture/credits?pictureIds=${encodeURIComponent([...new Set(pictureIds)].join(","))}`,
          []
        )
      )
    : {}

  let contactCardData = { socials: [], stores: [], contactInfo: {} }
  const artistID = Number(artistData?.artist?.artistID || artistData?.artist?.ArtistID || 0)
  if (artistID > 0) {
    try {
      const contactsRes = await serverFetch(`/contact/artist/${artistID}`)
      if (contactsRes.ok) {
        const contactsData = await contactsRes.json()
        const rows = Array.isArray(contactsData?.contacts) ? contactsData.contacts : []
        contactCardData = pickContactCardData(rows)
      }
    } catch (error) {
      console.error(`Error fetching contacts for artist ${artistID}:`, error)
    }
  }

  if (artistData.artist) {
    artistData.artist = {
      ...artistData.artist,
      loves: artistData.artist.loves || getRandomCount(),
      likes: artistData.artist.likes || getRandomCount(),
      followers: artistData.artist.followers || getRandomCount(),
    }
  }

  if (process.env.DEBUG === "true") console.groupEnd()

  return {
    artist: artistData.artist,
    slug,
    profilePic: artistData.profilePic,
    logoPic: artistData.logoPic || artistData.LogoPic || artistData.artist?.logoPic || artistData.artist?.LogoPic,
    coverPic: artistData.coverPic,
    listings: artistData.listings,
    links: artistData.links,
    contactCardData,
    pictureCreditsById,
  }
}

export default Artist


