/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/


import Image from "next/image"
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
      <section className="text-center py-12 relative overflow-hidden">
        <div className="absolute inset-0 bg-black/50 z-10"></div>
        <div className="relative z-20">
          <h1 className="text-5xl md:text-7xl font-extrabold mb-6 text-primary">
            TAG News Service
          </h1>
          <p className="text-xl md:text-2xl mb-8 max-w-3xl mx-auto text-white">
            
          </p>
        </div>
        <div className="absolute inset-0 -z-10">
          <Image
            src="https://tagstatic.blob.core.windows.net/pexels/pexels-markus-winkler-1430818-3812433-merchandiseclothingrack.jpg"
            alt="News service background image"
            fill
            priority
            sizes="100vw"
            className="object-cover"
            style={{ objectFit: "cover" }}
            unoptimized
          />
        </div>
      </section>
      <main className="container mx-auto px-4 py-8 flex-1 w-full">
        {/* News Service Section */}
        <section className="py-12 bg-base-100 rounded-box shadow-lg px-6 mb-12">
          <h2 className="text-2xl font-bold mb-4 text-primary text-center">
            By Artists, For Artists
          </h2>
          <div className="max-w-4xl mx-auto text-center mb-12">
            <p className="text-lg text-base-content/80 mb-6">
              The TAG News Service spotlights the lives, ideas, and creative journeys of our community. Through interviews, cultural coverage, and research, we document what it means to be a working artist today—with integrity, curiosity, and artist-first perspective.
            </p>
            <p className="text-lg text-base-content/80">
              Our writers blend narrative storytelling with community insight, conducting interviews with artists, capturing conversations, and producing content that celebrates visibility and discovery. We follow ethical journalistic standards while staying rooted in the voices of creators.
            </p>
          </div>
          <h3 className="text-xl font-bold mb-8 text-center text-primary">
            Stories, Spotlights, and News
          </h3>
          {error ? (
            <p role="alert" className="text-center text-error">{error}</p>
          ) : items.length === 0 ? (
            <p className="text-center text-base-content/70">No published news stories are available yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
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



        {/* Call to Action / Footer */}
        <section className="py-16 bg-linear-to-r from-purple-800 to-pink-700 rounded-box shadow-lg px-6">
          <div className="container mx-auto px-4 text-center">
            <h2 className="text-3xl md:text-4xl font-bold mb-6 text-base-100">Stay Informed with TAG News</h2>
            <p className="text-xl mb-8 max-w-2xl mx-auto text-base-100">
              Subscribe to our newsletter for the latest articles, artist spotlights, and industry insights.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link href="/newsletter" className="btn btn-lg btn-primary">
                Subscribe to Newsletter
              </Link>
            </div>
          </div>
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
