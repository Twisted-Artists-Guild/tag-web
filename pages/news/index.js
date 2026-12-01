/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/


import Link from "next/link"
import TagSEO from "@/components/TagSEO"
import NewsCard from "@/components/cards/card_news"
import serverFetch from "@/libs/serverFetch"
import PageManagementPanel from "@/components/page-management-panel"

export default function News({ items, nextCursor, error }) {
  const pageMetaData = {
    title: "TAG News Service",
    description: "Read artist interviews, community stories, and cultural coverage from the News Service.",
    keywords: "artist interviews, art news, community stories, TAG news service",
    og: {
      title: "TAG News Service | Artist Stories and Coverage",
      description: "Artist interviews, community stories, and cultural coverage from Platform.",
    },
  }

  return (
    
    <div className="min-h-screen flex flex-col bg-base-100 text-base-content">
      <TagSEO metadataProp={pageMetaData} canonicalSlug="news" />
      <div className="container mx-auto px-4 pt-2">
        <PageManagementPanel entityType="news" isIndex />
      </div>
      {/* Hero Section */}
      <section className="text-center py-12 bg-linear-to-br from-base-200 to-base-100">
        <h1 className="text-5xl md:text-7xl font-extrabold mb-4 text-primary">
          TAG News Service
        </h1>
        <p className="text-xl md:text-2xl text-base-content/80 mb-6 max-w-3xl mx-auto px-4">
          The TAG News Service spotlights the lives, ideas, and creative journeys of our community. Through interviews, cultural coverage, and research, we document what it means to be a working artist today—with integrity, curiosity, and artist-first perspective.
        </p>
        <p className="text-lg text-base-content/60 max-w-2xl mx-auto px-4">
          Our writers blend narrative storytelling with community insight, conducting interviews with artists, capturing conversations, and producing content that celebrates visibility and discovery. We follow ethical journalistic standards while staying rooted in the voices of creators.
        </p>
      </section>
      <main className="container mx-auto px-4 py-8 flex-1 w-full">
        {/* News Service Section */}
        <section>
          <h2 className="text-2xl font-bold mb-4 text-primary text-center">
            By Artists, For Artists
          </h2>
          <h3 className="text-xl font-bold mb-8 text-center text-primary">
            Stories, Spotlights, and News
          </h3>
          {error ? (
            <p role="alert" className="text-center text-error">{error}</p>
          ) : items.length === 0 ? (
            <p className="text-center text-base-content/70">No published news stories are available yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {items.map((item) => (
              <NewsCard
                key={item.newsStoryID}
                news={item}
                size="md"
                orientation="vertical"
                showIdentityGlow={false}
              />
              ))}
            </div>
          )}
          {!error && nextCursor && (
            <nav aria-label="News pagination" className="mt-8 text-center">
              <Link href={`/news?cursor=${nextCursor}`} className="btn btn-outline">Older stories</Link>
            </nav>
          )}
        </section>
      </main>
    </div>
    
  )
}

export async function getServerSideProps({ query, res }) {
  const cursor = query.cursor
  if (cursor !== undefined && (typeof cursor !== "string" || !/^[1-9]\d*$/.test(cursor) || Number(cursor) > 2147483647)) {
    res.statusCode = 400
    return { props: { items: [], nextCursor: null, error: "Invalid news page cursor." } }
  }

  try {
    const response = await serverFetch(`/news?pageSize=20${cursor ? `&cursor=${cursor}` : ""}`)
    if (!response.ok) throw new Error(`News API returned ${response.status}`)
    const data = await response.json()
    if (!Array.isArray(data.items) || (data.nextCursor !== null && (!Number.isInteger(data.nextCursor) || data.nextCursor <= 0))) {
      throw new Error("News API returned an invalid listing")
    }
    return { props: { items: data.items, nextCursor: data.nextCursor, error: null } }
  } catch (error) {
    console.error("Failed to load public news stories:", error)
    res.statusCode = 503
    return { props: { items: [], nextCursor: null, error: "News is temporarily unavailable. Please try again later." } }
  }
}
