import { useEffect, useId, useState } from "react"
import { normalizeVenueChoice, venueSearchUrl } from "@/utils/artist-events"

// Finds a public venue by name for an artist's event. Search, then press a result to choose it.
export default function VenuePicker({ value, onChange, error }) {
  const uid = useId()
  const [query, setQuery] = useState("")
  const [state, setState] = useState({ loading: true, failed: false, options: [] })

  useEffect(() => {
    let cancelled = false
    const timer = setTimeout(() => {
      fetch(venueSearchUrl(query))
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error("failed"))))
        .then((data) => {
          if (cancelled) return
          const options = (Array.isArray(data?.items) ? data.items : []).map(normalizeVenueChoice).filter(Boolean)
          setState({ loading: false, failed: false, options })
        })
        .catch(() => { if (!cancelled) setState({ loading: false, failed: true, options: [] }) })
    }, query ? 300 : 0)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [query])

  return (
    <div className="space-y-2">
      {value ? <p className="text-sm">Chosen venue: <strong>{value.name}</strong> <button type="button" className="btn btn-xs btn-ghost" onClick={() => onChange(null)}>Change</button></p> : null}
      {!value ? (
        <>
          <input
            id={`${uid}-search`}
            type="search"
            className={`input input-bordered w-full ${error ? "input-error" : ""}`}
            placeholder="Search venues by name"
            aria-label="Search venues"
            aria-invalid={error ? "true" : "false"}
            value={query}
            maxLength={100}
            onChange={(e) => setQuery(e.target.value)}
          />
          <ul className="menu bg-base-100 rounded-box border border-base-300 max-h-60 overflow-auto" aria-live="polite">
            {state.loading ? <li className="p-2 text-sm">Loading venues…</li> : null}
            {state.failed ? <li className="p-2 text-sm text-error">Venues could not be loaded.</li> : null}
            {!state.loading && !state.failed && state.options.length === 0 ? <li className="p-2 text-sm">No venues match.</li> : null}
            {state.options.map((option) => (
              <li key={option.id}>
                <button type="button" onClick={() => onChange(option)}>
                  <span className="font-medium">{option.name}</span>
                  {option.place ? <span className="text-xs text-base-content/60">{option.place}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {error ? <p className="text-sm text-error">{error}</p> : null}
    </div>
  )
}
