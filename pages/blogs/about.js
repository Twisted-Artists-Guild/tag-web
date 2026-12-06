/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/

import Link from "next/link"
import TagSEO from "@/components/TagSEO"

const topics = [
  ["Company News & Announcements", "Updates on the Guild's growth, partnerships, initiatives, governance, and strategic direction."],
  ["Product & Platform Updates", "New features, development milestones, technical improvements, and behind-the-scenes looks at how the platform evolves."],
  ["Vision & Strategy", "Long-form articles exploring artist ownership, creative entrepreneurship, community governance, and the future of the arts."],
  ["Business Best Practices", "Guides, lessons, and practical advice for artists, venues, creative entrepreneurs, and organizations seeking sustainable success."],
  ["Artist & Community Stories", "Spotlights celebrating achievements, innovations, and contributions across the Guild community."],
  ["Press Releases", "Official statements and public announcements from Twisted Artists Guild."],
]

export default function AboutGuildJournal() {
  const metadata = {
    title: "About The Guild Journal",
    description: "Explore the purpose, scope, contributors, and editorial standards of Twisted Artists Guild's official publication.",
    og: {
      title: "About The Guild Journal",
      description: "The official voice of Twisted Artists Guild.",
    },
  }

  return (
    <div className="min-h-screen flex flex-col bg-base-100 text-base-content">
      <TagSEO metadataProp={metadata} canonicalSlug="blogs/about" />
      <header className="text-center py-12 bg-linear-to-br from-base-200 to-base-100">
        <h1 className="text-5xl md:text-7xl font-extrabold mb-4 text-primary">About The Guild Journal</h1>
        <p className="text-xl md:text-2xl text-base-content/80 mb-6 max-w-3xl mx-auto px-4">
          Building the future of artist-owned culture.
        </p>
        <Link href="/blogs" className="link link-primary">Read The Guild Journal</Link>
      </header>
      <main className="container mx-auto px-4 py-8 flex-1 w-full max-w-6xl space-y-12">
        <section aria-labelledby="journal-purpose" className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
          <div className="space-y-4 text-lg">
            <h2 id="journal-purpose" className="text-3xl font-bold text-primary">Our Purpose</h2>
            <p>The Guild Journal is the official voice of Twisted Artists Guild.</p>
            <p>Building a stronger creative economy requires more than technology. It requires transparency, communication, education, and a willingness to share both successes and lessons learned. The Guild Journal exists to document our journey, communicate our mission, and provide practical value to the communities we serve.</p>
            <p>Every article reflects the perspectives, initiatives, and work of Twisted Artists Guild and its team members.</p>
          </div>
          <figure className="rounded-box border-2 border-dashed border-base-content/30 bg-base-200 p-6">
            <div className="aspect-video flex items-center justify-center" aria-hidden="true">
              <span className="text-lg font-semibold">Photo coming soon</span>
            </div>
            <figcaption className="text-center text-base-content/70">Future photo: Guild collaborators building together.</figcaption>
          </figure>
        </section>
        <section aria-labelledby="journal-topics" className="space-y-6">
          <h2 id="journal-topics" className="text-3xl font-bold text-primary">What We Publish</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {topics.map(([title, description]) => (
              <div key={title} className="rounded-box bg-base-200 p-6 space-y-3">
                <h3 className="text-xl font-bold text-primary">{title}</h3>
                <p>{description}</p>
              </div>
            ))}
          </div>
          <h3 className="text-xl font-bold">Business Best Practices: Topics May Include</h3>
          <ul className="list-disc pl-6 space-y-2 md:columns-2">
            {["Contracts and negotiations", "Pricing creative work", "Marketing and audience growth", "Event management", "Financial management", "Intellectual property", "Cooperative and community ownership models", "Professional development"].map((topic) => <li key={topic}>{topic}</li>)}
          </ul>
        </section>
        <section aria-labelledby="journal-standards" className="space-y-4 text-lg">
          <h2 id="journal-standards" className="text-3xl font-bold text-primary">Editorial Standards</h2>
          <p className="font-semibold">The Guild Journal is not an independent news publication.</p>
          <p>Its purpose is to communicate on behalf of Twisted Artists Guild and support its mission. Articles may express organizational viewpoints and advocate for positions aligned with the Guild&apos;s values and objectives.</p>
          <p>We strive for honesty, accuracy, transparency, and accountability in everything we publish.</p>
        </section>
        <section aria-labelledby="journal-contributors" className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
          <figure className="rounded-box border-2 border-dashed border-base-content/30 bg-base-200 p-6">
            <div className="aspect-video flex items-center justify-center" aria-hidden="true">
              <span className="text-lg font-semibold">Photo coming soon</span>
            </div>
            <figcaption className="text-center text-base-content/70">Future photo: The people and creative work behind the Journal.</figcaption>
          </figure>
          <div className="space-y-4 text-lg">
            <h2 id="journal-contributors" className="text-3xl font-bold text-primary">Who Writes For The Journal</h2>
            <p>Articles are authored by:</p>
            <ul className="list-disc pl-6 space-y-2">
              {["TAG staff", "TAG leadership", "Invited contributors", "Subject matter experts working with the Guild"].map((contributor) => <li key={contributor}>{contributor}</li>)}
            </ul>
            <p>All content is reviewed according to internal editorial standards before publication.</p>
          </div>
        </section>
      </main>
    </div>
  )
}
