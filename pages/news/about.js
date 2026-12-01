/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/

import Link from "next/link"
import TagSEO from "@/components/TagSEO"

const topics = [
  ["Arts & Culture", "Reporting on artists, creative projects, exhibitions, performances, and cultural developments."],
  ["Venues & Organizations", "Coverage of the spaces and institutions that support creative communities."],
  ["Events & Festivals", "Announcements, previews, reporting, reviews, and post-event coverage."],
  ["Profiles & Interviews", "Stories about the people building culture in their communities."],
  ["Industry & Business", "Coverage of trends, challenges, opportunities, and best practices affecting artists and creative organizations."],
  ["Public Interest Reporting", "Fact-based reporting on issues that impact creative communities and the people who depend on them."],
  ["Community Stories", "Local reporting and contributor-generated journalism focused on preserving stories that may otherwise go untold."],
]

const principles = [
  ["Accuracy", "Facts come before narratives. We are committed to verification, sourcing, and correction when errors occur."],
  ["Independence", "Reporting should serve readers and communities first."],
  ["Transparency", "Conflicts of interest, sponsorships, partnerships, and corrections should be clearly disclosed."],
  ["Fairness", "Stories deserve context. People deserve to be represented accurately and in good faith."],
  ["Accountability", "Trust is earned through consistent standards and responsible reporting."],
  ["Preservation", "Journalism is not only about today's headlines. It is also about creating a lasting historical record."],
]

export default function AboutArtsRecord() {
  const metadata = {
    title: "About The Arts Record",
    description: "Explore the mission, community-powered journalism, and editorial principles guiding The Arts Record.",
    og: {
      title: "About The Arts Record",
      description: "The public record of creative communities.",
    },
  }

  return (
    <div className="min-h-screen flex flex-col bg-base-100 text-base-content">
      <TagSEO metadataProp={metadata} canonicalSlug="news/about" />
      <header className="text-center py-12 bg-linear-to-br from-base-200 to-base-100">
        <h1 className="text-5xl md:text-7xl font-extrabold mb-4 text-primary">About The Arts Record</h1>
        <p className="text-xl md:text-2xl text-base-content/80 mb-6 max-w-3xl mx-auto px-4">
          The public record of creative communities.
        </p>
        <Link href="/news" className="link link-primary">Read The Arts Record</Link>
      </header>
      <main className="container mx-auto px-4 py-8 flex-1 w-full max-w-6xl space-y-12">
        <section aria-labelledby="record-mission" className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
          <div className="space-y-4 text-lg">
            <h2 id="record-mission" className="text-3xl font-bold text-primary">Our Mission</h2>
            <p>The Arts Record exists to document, preserve, and report on the communities that create culture.</p>
            <p>Artists, venues, organizers, festivals, nonprofits, creative businesses, and community leaders shape the cultural life of every region. Their work has lasting social, economic, and historical impact, yet many of their stories are never meaningfully documented.</p>
            <p>We believe creative communities deserve journalism that treats their work as part of the public record.</p>
            <p>Our mission is simple:</p>
            <p><strong>Report accurately. Document faithfully. Preserve what matters.</strong></p>
          </div>
          <figure className="rounded-box border-2 border-dashed border-base-content/30 bg-base-200 p-6">
            <div className="aspect-video flex items-center justify-center" aria-hidden="true">
              <span className="text-lg font-semibold">Photo coming soon</span>
            </div>
            <figcaption className="text-center text-base-content/70">Future photo: Creative communities and the stories they share.</figcaption>
          </figure>
        </section>
        <section aria-labelledby="record-today" className="space-y-4 text-lg">
          <h2 id="record-today" className="text-3xl font-bold text-primary">What We Are Today</h2>
          <p>The Arts Record currently operates as a publishing platform and editorial experiment within Twisted Artists Guild.</p>
          <p>It serves as both a publication and a testing ground for new models of community-driven journalism. The platform&apos;s tools, contributor systems, editorial workflows, and compensation models are being developed alongside the broader Guild ecosystem.</p>
          <p>Today we are building the foundation.</p>
          <p>Tomorrow we may become a formal editorial department, a standalone division, or an independent organization dedicated to serving the public interest.</p>
        </section>
        <section aria-labelledby="record-difference" className="space-y-4 text-lg">
          <h2 id="record-difference" className="text-3xl font-bold text-primary">What Makes Us Different</h2>
          <p>Most media organizations depend heavily on advertising revenue.</p>
          <p>Advertising can create incentives that prioritize traffic, outrage, controversy, and short-term engagement over long-term value.</p>
          <p>The Arts Record is designed with a different objective.</p>
          <p>Our success is measured by how effectively we help communities become more informed, connected, discoverable, and historically documented.</p>
          <p>When readers discover a local venue, learn about an artist, attend an event, or better understand an issue affecting their community, the publication has created value.</p>
          <p>Because of this, we can explore sustainable contributor compensation and editorial models without relying exclusively on advertising-driven incentives.</p>
        </section>
        <section aria-labelledby="record-coverage" className="space-y-6">
          <h2 id="record-coverage" className="text-3xl font-bold text-primary">What We Cover</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {topics.map(([title, description]) => (
              <div key={title} className="rounded-box bg-base-200 p-6 space-y-3">
                <h3 className="text-xl font-bold text-primary">{title}</h3>
                <p>{description}</p>
              </div>
            ))}
          </div>
        </section>
        <section aria-labelledby="record-contributors" className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
          <figure className="rounded-box border-2 border-dashed border-base-content/30 bg-base-200 p-6">
            <div className="aspect-video flex items-center justify-center" aria-hidden="true">
              <span className="text-lg font-semibold">Photo coming soon</span>
            </div>
            <figcaption className="text-center text-base-content/70">Future photo: Community correspondents reporting in the field.</figcaption>
          </figure>
          <div className="space-y-4 text-lg">
            <h2 id="record-contributors" className="text-3xl font-bold text-primary">Community-Powered Journalism</h2>
            <p>The best stories are often told by people closest to them.</p>
            <p>The Arts Record is designed to support contributions from:</p>
            <ul className="list-disc pl-6 space-y-2">
              {["Journalists", "Artists", "Photographers", "Writers", "Community correspondents", "Event organizers", "Subject matter experts", "Guild members"].map((contributor) => <li key={contributor}>{contributor}</li>)}
            </ul>
            <p>As the platform matures, contributors may be compensated for published work through transparent editorial and compensation policies.</p>
            <p>Our goal is not merely to publish stories.</p>
            <p>Our goal is to create opportunities for communities to document themselves.</p>
          </div>
        </section>
        <section aria-labelledby="record-principles" className="space-y-6">
          <h2 id="record-principles" className="text-3xl font-bold text-primary">Editorial Principles</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {principles.map(([title, description]) => (
              <div key={title} className="rounded-box bg-base-200 p-6 space-y-3">
                <h3 className="text-xl font-bold text-primary">{title}</h3>
                <p>{description}</p>
              </div>
            ))}
          </div>
        </section>
        <section aria-labelledby="record-vision" className="space-y-4 text-lg">
          <h2 id="record-vision" className="text-3xl font-bold text-primary">Our Vision</h2>
          <p>We believe every community deserves its own record.</p>
          <p>A place where artists are documented, venues are remembered, events are preserved, and important stories are not lost to time.</p>
          <p>The Arts Record is an effort to build that foundation.</p>
          <p>Today, it is a platform.</p>
          <p>Tomorrow, it may become a newsroom, a department, an independent publication, or something entirely new.</p>
          <p>Whatever form it takes, its purpose will remain the same:</p>
          <p><strong>To serve as the public record of creative communities.</strong></p>
        </section>
      </main>
    </div>
  )
}
