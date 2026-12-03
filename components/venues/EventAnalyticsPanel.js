import { useEffect, useState } from "react"
import { analyticsUrl, formatMoney, summaryTiles } from "@/utils/event-analytics"

// Attendance and sales for one event (Admin role and above; the API refuses everyone else).
export default function EventAnalyticsPanel({ eventId }) {
  const [state, setState] = useState({ loading: true, error: "", data: null })

  useEffect(() => {
    let cancelled = false
    fetch(analyticsUrl(eventId))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status === 403 ? "Only event admins can see the numbers." : "The numbers could not be loaded."))))
      .then((data) => { if (!cancelled) setState({ loading: false, error: "", data }) })
      .catch((e) => { if (!cancelled) setState({ loading: false, error: e.message, data: null }) })
    return () => { cancelled = true }
  }, [eventId])

  const { data } = state
  return (
    <section className="mt-8" aria-labelledby="event-analytics-heading">
      <h2 id="event-analytics-heading" className="text-xl font-bold mb-3">Attendance and sales</h2>
      {state.loading && <p aria-live="polite">Loading…</p>}
      {state.error && <p role="alert" className="text-sm text-base-content/70">{state.error}</p>}
      {data && (
        <>
          <dl className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {summaryTiles(data).map((tile) => (
              <div key={tile.label} className="rounded-box border border-base-300 p-3">
                <dt className="text-xs text-base-content/70">{tile.label}</dt>
                <dd className="text-lg font-semibold">{tile.value}</dd>
              </div>
            ))}
          </dl>
          <div className="overflow-x-auto mt-4">
            <table className="table table-sm">
              <caption className="text-left font-semibold mb-1">By ticket type</caption>
              <thead><tr><th>Type</th><th>Price</th><th>Sold</th><th>Checked in</th><th>Gross</th></tr></thead>
              <tbody>
                {(data.byTier || []).map((t) => <tr key={t.eventTicketTypeID}><td>{t.name}</td><td>{formatMoney(t.priceCents)}</td><td>{t.sold}</td><td>{t.redeemed}</td><td>{formatMoney(t.grossCents)}</td></tr>)}
              </tbody>
            </table>
          </div>
          <div className="grid md:grid-cols-2 gap-4 mt-4">
            <div className="overflow-x-auto">
              <table className="table table-sm">
                <caption className="text-left font-semibold mb-1">Sales over time</caption>
                <thead><tr><th>Day</th><th>Tickets</th><th>Gross</th></tr></thead>
                <tbody>{(data.salesOverTime || []).map((s) => <tr key={s.date}><td>{s.date}</td><td>{s.tickets}</td><td>{formatMoney(s.grossCents)}</td></tr>)}</tbody>
              </table>
            </div>
            <div className="overflow-x-auto">
              <table className="table table-sm">
                <caption className="text-left font-semibold mb-1">Check-ins by hour (UTC)</caption>
                <thead><tr><th>Hour</th><th>Check-ins</th></tr></thead>
                <tbody>{(data.checkInActivity || []).map((c) => <tr key={c.hourUtc}><td>{String(c.hourUtc).replace("T", " ").slice(0, 16)}</td><td>{c.checkIns}</td></tr>)}</tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
