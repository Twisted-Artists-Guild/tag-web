import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { getApiErrorMessage } from "@/utils/venue-form"
import { businessLabel, linkUrl, linkableBusinesses, listUrl } from "@/utils/business-links"

async function request(url, method = "GET") {
  const response = await fetch(url, { method })
  if (!response.ok) throw new Error(getApiErrorMessage(await response.text(), response.status, "save the change"))
  return response.status === 204 ? null : response.json()
}

// Shows the businesses linked to an artist or venue, and lets its managers link one of their own businesses or remove a link.
export default function BusinessLinksPanel({ entityType, entityId }) {
  const [linked, setLinked] = useState(null)
  const [mine, setMine] = useState([])
  const [choice, setChoice] = useState("")
  const [message, setMessage] = useState("")

  const fetchAll = useCallback(
    () => Promise.all([request(listUrl(entityType, entityId)), request("/api/Business")]),
    [entityType, entityId],
  )

  const reload = async () => {
    const [linkedList, myBusinesses] = await fetchAll()
    setLinked(linkedList)
    setMine(myBusinesses)
  }

  useEffect(() => {
    let cancelled = false
    fetchAll()
      .then(([linkedList, myBusinesses]) => {
        if (cancelled) return
        setLinked(linkedList)
        setMine(myBusinesses)
      })
      .catch((error) => !cancelled && setMessage(error.message))
    return () => {
      cancelled = true
    }
  }, [fetchAll])

  const change = async (businessId, method) => {
    try {
      await request(linkUrl(entityType, businessId, entityId), method)
      setChoice("")
      setMessage("")
      await reload()
    } catch (error) {
      setMessage(error.message)
    }
  }

  const options = linkableBusinesses(mine, linked)

  return (
    <section className="space-y-3" aria-labelledby={`business-links-${entityType}`}>
      <div>
        <h3 id={`business-links-${entityType}`} className="text-lg font-semibold">Businesses</h3>
        <p className="text-sm text-base-content/70">
          The legal or financial organizations that operate this {entityType}. You can link businesses you manage.
        </p>
      </div>

      {message && <div role="alert" className="alert alert-error text-sm">{message}</div>}
      {!linked && !message && <p>Loading…</p>}

      {linked && (
        <>
          {linked.length === 0 && <p className="text-base-content/70">No business linked yet.</p>}
          <ul className="space-y-2">
            {linked.map((business) => (
              <li key={business.businessEntityId} className="flex flex-wrap items-center justify-between gap-2 rounded-box border border-base-300 p-3">
                <span>
                  <span className="font-medium">{business.name}</span> <span className="badge badge-outline badge-sm">{business.status}</span>
                </span>
                <span className="flex gap-2">
                  {business.canManage && <Link href={`/portal/business/${business.businessEntityId}`} className="btn btn-ghost btn-xs">Open</Link>}
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    onClick={() => window.confirm(`Remove ${business.name} from this ${entityType}?`) && change(business.businessEntityId, "DELETE")}
                  >
                    Remove
                  </button>
                </span>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-end gap-2">
            <label className="form-control">
              <span className="label-text">Link one of your businesses</span>
              <select className="select select-bordered select-sm" value={choice} onChange={(event) => setChoice(event.target.value)}>
                <option value="">Choose a business</option>
                {options.map((business) => (
                  <option key={business.businessEntityID} value={business.businessEntityID}>{businessLabel(business)}</option>
                ))}
              </select>
            </label>
            <button type="button" className="btn btn-sm btn-primary" disabled={!choice} onClick={() => change(choice, "POST")}>Link</button>
            <Link href="/portal/business/new" className="btn btn-sm btn-ghost">Add a new business</Link>
          </div>
          {options.length === 0 && <p className="text-xs text-base-content/60">You have no other business to link. Create one first.</p>}
        </>
      )}
    </section>
  )
}
