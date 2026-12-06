/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/
import Image from "next/image"
import Link from "next/link"
import { CalendarIcon } from "lucide-react"
import { getRandomStockPhotoByCategory } from "@/utils/stockPhotos"
import TagSEO from "@/components/TagSEO"
import EventDiscoveryList from "@/components/events/EventDiscoveryList"
import { buildPageQuery, parseDiscoveryQuery } from "@/utils/event-discovery"
import { useRouter } from "next/router"

const pageDescription = "Find DJs, live bands, dance troupes, circus acts, theater, exhibitions, artist talks, classes, and workshops."

export default function EventsLanding() {
  const router = useRouter()
  const filters = parseDiscoveryQuery(router.query)
  const changeFilters = (next) => router.push({ pathname: "/events", query: buildPageQuery(next), hash: "browse" }, undefined, { shallow: true })
  const pageMetaData = {
    title: "Events",
    description: pageDescription,
    keywords: "art events, performances, showcases, creative workshops, artist community",
    og: {
      title: "Platform Events",
      description: pageDescription,
    },
  }

  return (
    
    <div className="min-h-screen bg-gray-100 text-base-content">
      <TagSEO metadataProp={pageMetaData} canonicalSlug="events" />
      {/* Hero Section */}
      <div className="relative h-[60vh] flex items-center justify-center overflow-hidden">
        <div className="absolute inset-0 bg-black/50 z-10"></div>
        <div className="relative z-20 text-center px-4 max-w-5xl mx-auto">
          <h1 className="text-5xl md:text-7xl font-extrabold mb-6 text-transparent bg-clip-text bg-linear-to-r from-purple-400 to-pink-600">
            Experience Performance Art Event Management Like Never Before
          </h1>
          <p className="text-xl md:text-2xl mb-8 max-w-3xl mx-auto text-white">
            {pageDescription}
          </p>
          {/* Social Features Badge */}
          <div className="badge badge-secondary badge-lg gap-2 mb-6">
            <CalendarIcon className="w-4 h-4" />
            <span>Event Social Features Enabled</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="#browse" className="btn btn-primary btn-lg">
              Upcoming Events
            </Link>
            <Link href="/events/calendar" className="btn btn-secondary btn-lg">
              Calendar
            </Link>
          </div>
        </div>
        <div className="absolute inset-0 -z-10">
          <Image
            src="https://tagstatic.blob.core.windows.net/pexels/pexels-sebastian-ervi-866902-1763075-bandNcrowd.jpg"
            alt="Band performing for a crowd at an event"
            fill
            priority
            sizes="100vw"
            className="object-cover"
            unoptimized
            style={{ objectFit: "cover" }}
          />
        </div>
      </div>

      <main className="container mx-auto px-4 py-8">
        <section id="browse" className="py-12 bg-base-100 rounded-box shadow-lg px-6 mb-12 scroll-mt-20">
          <h2 className="text-2xl font-bold mb-4 border-b pb-2 text-primary text-center">Upcoming Events</h2>
          {router.isReady && <EventDiscoveryList filters={filters} onFiltersChange={changeFilters} />}
        </section>
      </main>
    </div>
    
  )
}

EventsLanding.getInitialProps = async () => {
  // Generate sample events for sidebar
  const upcomingEvents = [
    {
      id: "event-1",
      name: "Contemporary Art Exhibition", 
      date: "March 15, 2025",
      location: "TAG Gallery Downtown",
      description: "Featuring emerging local artists"
    },
    {
      id: "event-2",
      name: "Performance Art Workshop",
      date: "March 22, 2025", 
      location: "Community Arts Center",
      description: "Interactive workshop for all skill levels"
    },
    {
      id: "event-3",
      name: "Artist Talk & Networking",
      date: "April 5, 2025",
      location: "Virtual Event",
      description: "Connect with fellow artists and creators"
    }
  ]

  // Featured artists for events
  const featuredArtists = [
    {
      id: "event-artist-1",
      name: "Jordan Kim",
      avatar: "/placeholder.svg?height=48&width=48",
      specialty: "Performance Art",
      rating: 4.9,
      location: "Seattle, WA"
    },
    {
      id: "event-artist-2",
      name: "Alex Thompson", 
      avatar: "/placeholder.svg?height=48&width=48",
      specialty: "Installation Art",
      rating: 4.8,
      location: "Denver, CO"
    }
  ]

  return {
    sidebarProps: {
      leftSidebarData: {
        events: upcomingEvents,
        artists: featuredArtists,
        contentType: "events",
        filters: [
          { label: "All Events", value: "all" },
          { label: "Exhibitions", value: "exhibitions" },
          { label: "Workshops", value: "workshops" },
          { label: "Performances", value: "performances" },
          { label: "Virtual Events", value: "virtual" },
          { label: "Free Events", value: "free" },
          { label: "This Week", value: "week" },
          { label: "This Month", value: "month" }
        ]
      },
      rightSidebarData: {
        cartItems: [
          {
            id: "event-cart-1",
            name: "Workshop: Digital Art Basics",
            price: 45.0,
            quantity: 1,
            image: getRandomStockPhotoByCategory('general'),
            artist: "TAG Education"
          },
          {
            id: "event-cart-2",
            name: "Exhibition VIP Pass",
            price: 25.0,
            quantity: 2,
            image: getRandomStockPhotoByCategory('painting'),
            artist: "TAG Gallery"
          },
          {
            id: "event-cart-3",
            name: "Performance Art Ticket",
            price: 30.0,
            quantity: 1,
            image: getRandomStockPhotoByCategory('artist'),
            artist: "TAG Performances"
          },
          {
            id: "event-cart-4",
            name: "Artist Meet & Greet",
            price: 15.0,
            quantity: 1,
            image: getRandomStockPhotoByCategory('general'),
            artist: "TAG Events"
          }
        ],
        stories: [
          {
            id: "event-story-1",
            author: "Event Organizer",
            avatar: getRandomStockPhotoByCategory('artist'),
            content: "Exciting lineup for this month's events! Don't forget to register early for the workshop spots.",
            timestamp: "1 hour ago"
          },
          {
            id: "event-story-2",
            author: "Artist Coordinator",
            avatar: getRandomStockPhotoByCategory('artist'), 
            content: "Last week's performance was absolutely incredible. The energy from the audience was amazing!",
            timestamp: "2 days ago"
          },
          {
            id: "event-story-3",
            author: "Workshop Instructor",
            avatar: getRandomStockPhotoByCategory('artist'),
            content: "Seeing students discover their artistic voice never gets old. Next workshop starts Monday!",
            timestamp: "3 days ago"
          },
          {
            id: "event-story-4",
            author: "Gallery Visitor",
            avatar: getRandomStockPhotoByCategory('artist'),
            content: "The current exhibition completely blew my mind. Such innovative approaches to traditional themes.",
            timestamp: "4 days ago"
          },
          {
            id: "event-story-5",
            author: "Performance Artist",
            avatar: getRandomStockPhotoByCategory('artist'),
            content: "Thrilled to be part of next month's showcase. Can't wait to share my new piece with everyone!",
            timestamp: "1 week ago"
          }
        ],
        notifications: [
          {
            id: "event-notif-1",
            message: "Workshop registration opens tomorrow at 9 AM",
            type: "info"
          },
          {
            id: "event-notif-2",
            message: "Limited spots available for VIP exhibition preview",
            type: "warning"
          },
          {
            id: "event-notif-3",
            message: "Early bird pricing ends this Friday!",
            type: "success"
          }
        ]
      }
    }
  }
}


