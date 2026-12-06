/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source - low-profit - human-first*/

import Image from "next/image"
import Link from "next/link"
import TagSEO from "@/components/TagSEO"
import { NewsCredit } from "@/components/cards/card_news"
import PhotoGallery from "@/components/cards/card_photoGallery"
import { sanitizeDefaultHtml, stripHtmlText } from "@/components/security/sanitize"
import serverFetch from "@/libs/serverFetch"
import PageManagementPanel from "@/components/page-management-panel"

export default function NewsStory({ story, body, galleryItems = [], error }) {
  if (error) {
    return (
      <main className="container mx-auto min-h-screen px-4 py-12">
        <p role="alert" className="text-error">{error}</p>
        <Link href="/news" className="btn btn-outline mt-6">Back to news</Link>
      </main>
    )
  }

  const title = stripHtmlText(story.title)
  const galleryImages = galleryItems.map((item) => ({
    original: item.thumbnailUrl || (item.pictureID ? item.url : "") || "/blank_image.png",
    thumbnail: item.thumbnailUrl || (item.pictureID ? item.url : "") || "/blank_image.png",
    mediaType: item.videoID ? "video" : "picture",
    sourceURL: item.url || "",
    embedURL: item.embedUrl || "",
    description: stripHtmlText(item.caption),
    originalAlt: stripHtmlText(item.caption) || title,
    thumbnailAlt: stripHtmlText(item.caption) || title,
  }))
  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl space-y-6 px-4 py-10">
      <TagSEO canonicalSlug={`news/${story.path}`} metadataProp={{
        title,
        description: stripHtmlText(story.byline),
        author: stripHtmlText(story.author.name),
        og: { title, description: stripHtmlText(story.byline), image: story.coverPic?.url },
      }} />
      <PageManagementPanel entityType="news" entity={story} slug={story.path} />
      <Link href="/news" className="link link-primary">Back to news</Link>
      <article className="space-y-6">
        <header className="space-y-4">
          {story.status === "archived" && <p className="badge badge-outline">Archived news</p>}
          <div className="flex items-center gap-4">
            {story.profilePic?.url && (
              <Image src={story.profilePic.url} alt={story.profilePic.altText || `${title} profile picture`} width={64} height={64} className="h-16 w-16 shrink-0 rounded-full object-cover" />
            )}
            <h1 className="text-3xl font-bold text-primary md:text-5xl">{title}</h1>
          </div>
          <p className="text-xl text-base-content/80">{stripHtmlText(story.byline)}</p>
          <time dateTime={story.publishedAt}>{new Date(story.publishedAt).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" })}</time>
          <div className="grid gap-3 sm:grid-cols-2">
            <NewsCredit credit={story.author} label="Written by" />
            <NewsCredit credit={story.editor} label="Edited by" />
          </div>
        </header>
        {story.coverPic?.url && (
          <div className="relative aspect-video overflow-hidden rounded-box">
            <Image src={story.coverPic.url} alt={story.coverPic.altText || title} fill sizes="(max-width: 768px) 100vw, 896px" className="object-cover" priority />
          </div>
        )}
        {galleryImages.length > 0 && (
          <PhotoGallery
            images={galleryImages}
            mode="standalone"
            navigationMode={galleryImages.length > 1 ? "hover" : "manual"}
            imageEffect="landscape"
            showThumbnails={galleryImages.length > 1}
          />
        )}
        <div className="prose prose-lg max-w-none" dangerouslySetInnerHTML={{ __html: sanitizeDefaultHtml(body) }} />
      </article>
    </main>
  )
}

export async function getServerSideProps({ params, res }) {
  if (typeof params.slug !== "string" || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(params.slug) || params.slug.length > 160) {
    return { notFound: true }
  }
  try {
    const response = await serverFetch(`/news/path/${encodeURIComponent(params.slug)}`)
    if (response.status === 404) return { notFound: true }
    if (!response.ok) throw new Error(`News API returned ${response.status}`)
    const data = await response.json()
    if (!data.story || typeof data.body !== "string" || !Array.isArray(data.galleryItems)) throw new Error("News API returned an invalid story")
    return { props: { story: data.story, body: data.body, galleryItems: data.galleryItems, error: null } }
  } catch (error) {
    console.error("Failed to load public news story:", error)
    res.statusCode = 503
    return { props: { story: null, body: "", error: "This news story is temporarily unavailable. Please try again later." } }
  }
}
