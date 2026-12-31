import Link from "next/link"
import { useRouter } from "next/router"
import { useEffect, useState } from "react"
import TagSEO from "@/components/TagSEO"
import FavoriteButton from "@/components/favorites/FavoriteButton"
import { buildMonthGrid, eventHref, monthKey, monthRange, parseMonth, shiftMonth } from "@/utils/event-discovery"

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

export default function EventsCalendar() {
  const router = useRouter()
  const month = parseMonth(router.query.month)
  const key = monthKey(month)
  const [state, setState] = useState({ loading: true, error: "", items: [] })

  useEffect(() => {
    if (!router.isReady) return undefined
    let cancelled = false
    const { from, to } = monthRange(parseMonth(router.query.month))
    setState((s) => ({ ...s, loading: true, error: "" }))
    fetch(`/api/event/calendar?${new URLSearchParams({ from, to })}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("The calendar could not be loaded."))))
      .then((data) => { if (!cancelled) setState({ loading: false, error: "", items: data.items || [] }) })
      .catch((e) => { if (!cancelled) setState({ loading: false, error: e.message, items: [] }) })
    return () => { cancelled = true }
  }, [router.isReady, key]) // eslint-disable-line react-hooks/exhaustive-deps

  const go = (delta) => router.push({ pathname: "/events/calendar", query: { month: monthKey(shiftMonth(month, delta)) } }, undefined, { shallow: true })
  const weeks = buildMonthGrid(month, state.items)

  return (
    <main className="container mx-auto px-4 py-8">
      <TagSEO metadataProp={{ title: "Events calendar", description: "Browse upcoming art events by month." }} canonicalSlug="events/calendar" />
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h1 className="text-3xl font-bold">{MONTH_NAMES[month.month - 1]} {month.year}</h1>
        <div className="join">
          <button className="join-item btn" onClick={() => go(-1)} aria-label="Previous month">‹</button>
          <button className="join-item btn" onClick={() => router.push("/events/calendar", undefined, { shallow: true })}>Today</button>
          <button className="join-item btn" onClick={() => go(1)} aria-label="Next month">›</button>
        </div>
        <Link href="/events#browse" className="btn btn-outline">List view</Link>
      </div>

      {state.error && <div role="alert" className="alert alert-error mb-4">{state.error}</div>}
      {state.loading && <p aria-live="polite">Loading…</p>}

      <div className="grid grid-cols-7 gap-px bg-base-300 border border-base-300 text-sm">
        {WEEKDAYS.map((d) => <div key={d} className="bg-base-200 p-2 text-center font-semibold">{d}</div>)}
        {weeks.flat().map((cell) => (
          <div key={cell.key} className={`min-h-24 p-1 ${cell.inMonth ? "bg-base-100" : "bg-base-200/60 text-base-content/50"}`}>
            <div className="text-xs font-semibold">{cell.day}</div>
            <ul className="space-y-1">
              {cell.items.slice(0, 3).map((item) => (
                <li key={`${item.eventID}-${item.occurrenceID ?? "x"}`} className="flex items-center gap-0.5">
                  <Link href={eventHref(item)} className="block min-w-0 flex-1 truncate rounded bg-primary/10 px-1 text-xs hover:bg-primary/20" title={item.title}>{item.title}</Link>
                  <FavoriteButton targetType="Event" targetId={item.eventID} label={item.title} className="shrink-0" />
                </li>
              ))}
              {cell.items.length > 3 && <li className="text-xs">+{cell.items.length - 3} more</li>}
            </ul>
          </div>
        ))}
      </div>
    </main>
  )
}
