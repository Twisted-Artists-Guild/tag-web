import Link from "next/link"
import FavoriteButton from "@/components/favorites/FavoriteButton"
import { useEffect, useState } from "react"
import {
  DISCOVERY_PAGE_SIZE,
  PRICE_OPTIONS,
  buildApiQuery,
  describeDates,
  eventHref,
  formatLocation,
  formatPriceFrom,
  formatWhen,
  hasActiveFilters,
  totalPages,
} from "@/utils/event-discovery"

// Lists upcoming public events. With showFilters the page owns the filters (kept in the URL); artistId / venueId narrow a list without a filter bar.
export default function EventDiscoveryList({ filters, onFiltersChange, showFilters = true, artistId = "", venueId = "", pageSize = DISCOVERY_PAGE_SIZE, emptyText = "No upcoming events match." }) {
  const [page, setPage] = useState(1)
  const [state, setState] = useState({ loading: true, error: "", items: [], total: 0 })
  const [categories, setCategories] = useState([])
  const [draft, setDraft] = useState(filters)
  const filtersKey = JSON.stringify(filters)

  useEffect(() => { setDraft(filters); setPage(1) }, [filtersKey]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!showFilters) return
    fetch("/api/eventcategory").then((r) => (r.ok ? r.json() : [])).then((list) => setCategories(Array.isArray(list) ? list : [])).catch(() => {})
  }, [showFilters])

  useEffect(() => {
    let cancelled = false
    setState((s) => ({ ...s, loading: true, error: "" }))
    fetch(`/api/event/discover?${buildApiQuery(filters, { page, pageSize, artistId, venueId })}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("Events could not be loaded."))))
      .then((data) => { if (!cancelled) setState({ loading: false, error: "", items: data.items || [], total: data.total || 0 }) })
      .catch((e) => { if (!cancelled) setState({ loading: false, error: e.message, items: [], total: 0 }) })
    return () => { cancelled = true }
  }, [filtersKey, page, artistId, venueId, pageSize]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (key) => (e) => setDraft((d) => ({ ...d, [key]: e.target.value }))
  const submit = (e) => { e.preventDefault(); onFiltersChange?.(draft) }
  const pages = totalPages(state.total, pageSize)

  return (
    <div>
      {showFilters && (
        <form onSubmit={submit} className="grid gap-3 md:grid-cols-4 mb-6" aria-label="Filter events">
          <input className="input input-bordered md:col-span-2" placeholder="Search events or venues" aria-label="Search" value={draft.q} onChange={set("q")} maxLength={100} />
          <select className="select select-bordered" aria-label="Category" value={draft.categoryId} onChange={set("categoryId")}>
            <option value="">Any category</option>
            {categories.map((c) => <option key={c.eventCategoryID} value={c.eventCategoryID}>{c.category}</option>)}
          </select>
          <select className="select select-bordered" aria-label="Price" value={draft.price} onChange={set("price")}>
            {PRICE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <input className="input input-bordered" placeholder="City" aria-label="City" value={draft.city} onChange={set("city")} maxLength={100} />
          <input className="input input-bordered" placeholder="State" aria-label="State" value={draft.state} onChange={set("state")} maxLength={100} />
          <label className="form-control"><span className="label-text text-xs">From</span><input type="date" className="input input-bordered" value={draft.from} onChange={set("from")} /></label>
          <label className="form-control"><span className="label-text text-xs">To</span><input type="date" className="input input-bordered" value={draft.to} onChange={set("to")} /></label>
          <div className="md:col-span-4 flex gap-2">
            <button type="submit" className="btn btn-primary">Search</button>
            {hasActiveFilters(filters) && <button type="button" className="btn btn-ghost" onClick={() => onFiltersChange?.({})}>Clear filters</button>}
            <Link href="/events/calendar" className="btn btn-outline ml-auto">Calendar view</Link>
          </div>
        </form>
      )}

      {state.error && <div role="alert" className="alert alert-error mb-4">{state.error}</div>}
      {state.loading && <p className="text-center py-8" aria-live="polite">Loading events…</p>}
      {!state.loading && !state.error && state.items.length === 0 && <p className="text-center py-8 text-base-content/70">{emptyText}</p>}

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {state.items.map((item) => (
          <li key={`${item.eventID}-${item.occurrenceID ?? "x"}`} className="card bg-base-100 border border-base-300 shadow-sm">
            <div className="card-body">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm text-primary font-semibold">{formatWhen(item)}</p>
                <FavoriteButton targetType="Event" targetId={item.eventID} label={item.title} />
              </div>
              <h3 className="card-title"><Link href={eventHref(item)} className="hover:underline">{item.title}</Link></h3>
              <p className="text-sm text-base-content/70">{formatLocation(item)}</p>
              {item.artistName && <p className="text-sm">By {item.artistName}</p>}
              <div className="flex flex-wrap gap-2 mt-1">
                {item.category && <span className="badge badge-outline">{item.category}</span>}
                <span className="badge badge-secondary">{formatPriceFrom(item)}</span>
                {describeDates(item) && <span className="badge badge-ghost">{describeDates(item)}</span>}
              </div>
              <div className="card-actions justify-end mt-2"><Link href={eventHref(item)} className="btn btn-sm btn-primary">Details &amp; tickets</Link></div>
            </div>
          </li>
        ))}
      </ul>

      {pages > 1 && (
        <div className="join flex justify-center mt-6">
          <button className="join-item btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="join-item btn btn-disabled">Page {page} of {pages}</span>
          <button className="join-item btn" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </div>
  )
}
