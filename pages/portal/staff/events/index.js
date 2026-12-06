import { useEffect, useState } from "react"
import { getServerSession } from "next-auth/next"
import TagSEO from "@/components/TagSEO"
import StaffContextNav from "@/components/portal/StaffContextNav"
import { authOptions } from "@/pages/api/auth/[...nextauth]"
import { isAdmin, isStaff } from "@/utils/authHelpers"
import { formatMoney } from "@/utils/event-analytics"
import { defaultRange, reconciliationMessage, reportUrl } from "@/utils/event-staff-report"

export default function StaffEventReport() {
  const [range, setRange] = useState(() => defaultRange())
  const [state, setState] = useState({ loading: true, error: "", data: null })
  const url = reportUrl(range)

  useEffect(() => {
    if (!url) return undefined
    let cancelled = false
    fetch(url)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("The report could not be loaded."))))
      .then((data) => { if (!cancelled) setState({ loading: false, error: "", data }) })
      .catch((e) => { if (!cancelled) setState({ loading: false, error: e.message, data: null }) })
    return () => { cancelled = true }
  }, [url])

  const { data } = state
  const [retrying, setRetrying] = useState(false)
  const [retryMessage, setRetryMessage] = useState("")
  const retry = async () => {
    setRetrying(true)
    setRetryMessage("")
    try {
      const response = await fetch("/api/staff/event-report/retry-ledger", { method: "POST" })
      const result = response.ok ? await response.json() : null
      setRetryMessage(result ? `Posted ${result.posted} of ${result.tried}. Reload to see the latest.` : "Could not try again.")
    } catch {
      setRetryMessage("Could not try again.")
    } finally {
      setRetrying(false)
    }
  }
  const set = (key) => (e) => { setState((s) => ({ ...s, loading: true })); setRange((r) => ({ ...r, [key]: e.target.value })) }
  const tiles = data ? [
    ["Tickets issued", data.tickets.issued], ["Free", data.tickets.free], ["Paid", data.tickets.paid], ["Checked in (scans)", data.checkIns],
    ["Gross sales", formatMoney(data.revenue.grossCents)], ["Platform fees", formatMoney(data.revenue.platformFeeCents)],
    ["Net to organizers", formatMoney(data.revenue.netToOrganizersCents)], ["Refunded", formatMoney(data.revenue.refundedCents)],
    ["Published events starting", data.events.publishedStartingInRange],
  ] : []

  return (
    <div className="min-h-screen bg-base-200 p-4 md:p-8">
      <TagSEO metadataProp={{ title: "Staff Event Report", description: "Platform event report.", robots: "no-index, no-follow" }} canonicalSlug="portal/staff/events" />
      <StaffContextNav />
      <div className="mx-auto max-w-5xl space-y-6">
        <h1 className="text-3xl font-bold text-primary">Event report</h1>
        <div className="flex flex-wrap gap-3 items-end">
          <label className="form-control"><span className="label-text text-xs">From</span><input type="date" className="input input-bordered" value={range.from} onChange={set("from")} /></label>
          <label className="form-control"><span className="label-text text-xs">To</span><input type="date" className="input input-bordered" value={range.to} onChange={set("to")} /></label>
        </div>
        {!url && <p role="alert" className="text-error">Choose a start before the end, within one year.</p>}
        {state.error && <p role="alert" className="text-error">{state.error}</p>}
        {url && state.loading && <p aria-live="polite">Loading…</p>}
        {data && data.ledger && data.ledger.failed > 0 && (
          <div role="alert" className="alert alert-warning flex-wrap">
            <span>{data.ledger.failed} ticket payment{data.ledger.failed === 1 ? "" : "s"} could not be posted to the ledger.</span>
            <button type="button" className="btn btn-sm" disabled={retrying} onClick={retry}>Try again</button>
            {retryMessage && <span aria-live="polite">{retryMessage}</span>}
          </div>
        )}
        {data && (
          <>
            <p role="status" className={`alert ${data.reconciliation.balanced ? "alert-success" : "alert-warning"}`}>{reconciliationMessage(data.reconciliation)}</p>
            <dl className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {tiles.map(([label, value]) => (
                <div key={label} className="rounded-box border border-base-300 bg-base-100 p-3"><dt className="text-xs text-base-content/70">{label}</dt><dd className="text-lg font-semibold">{value}</dd></div>
              ))}
            </dl>
            <div className="grid md:grid-cols-2 gap-4">
              <table className="table table-sm bg-base-100"><caption className="text-left font-semibold p-2">Events by status</caption>
                <tbody>{data.events.byStatus.map((s) => <tr key={s.status}><td>{s.status}</td><td>{s.count}</td></tr>)}</tbody></table>
              <table className="table table-sm bg-base-100"><caption className="text-left font-semibold p-2">Top events by tickets</caption>
                <thead><tr><th>Event</th><th>Tickets</th><th>Gross</th><th>Fee</th></tr></thead>
                <tbody>{data.topEvents.map((t) => <tr key={t.eventID}><td>{t.title}</td><td>{t.tickets}</td><td>{formatMoney(t.grossCents)}</td><td>{formatMoney(t.platformFeeCents)}</td></tr>)}</tbody></table>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export async function getServerSideProps(context) {
  const session = await getServerSession(context.req, context.res, authOptions)
  if (!session?.user) {
    return { redirect: { destination: `/api/auth/signin?callbackUrl=${encodeURIComponent("/portal/staff/events")}`, permanent: false } }
  }
  if (!isStaff(session) && !isAdmin(session)) return { notFound: true }
  return { props: {} }
}
