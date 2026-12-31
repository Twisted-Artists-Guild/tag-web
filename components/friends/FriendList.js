"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { friendListUrl, friendName, friendProfileHref, friendsErrorMessage, pageCount, FRIEND_PAGE_SIZE } from "@/utils/friends"
import { presenceLabel } from "@/utils/presence"

/**
 * One paged list of the Friends page: friends, incoming requests or outgoing requests. `actions` are the buttons shown on each row;
 * `onAction(action, item)` runs one. `reloadKey` changes whenever any list changed, so every list reloads. `onTotal` reports the count.
 */
export default function FriendList({ kind, title, emptyText, actions, onAction, reloadKey, onTotal, busyUserId }) {
  const [page, setPage] = useState(1)
  const [state, setState] = useState({ loading: true, error: "", items: [], total: 0 })

  const load = useCallback(async (targetPage) => {
    try {
      const response = await fetch(friendListUrl(kind, targetPage, FRIEND_PAGE_SIZE), { cache: "no-store" })
      if (!response.ok) throw new Error(friendsErrorMessage(response.status, await response.text().catch(() => "")))
      const data = await response.json()
      const total = Number(data?.total) || 0
      // The last row of a page was removed: go back one page.
      if ((data?.items ?? []).length === 0 && targetPage > 1 && total > 0) {
        setPage(pageCount(total))
        return
      }
      setState({ loading: false, error: "", items: Array.isArray(data?.items) ? data.items : [], total })
      onTotal?.(total)
    } catch (error) {
      setState((current) => ({ ...current, loading: false, error: error.message || "Could not load this list." }))
    }
  }, [kind, onTotal])

  useEffect(() => {
    load(page)
  }, [load, page, reloadKey])

  const pages = pageCount(state.total)

  return (
    <section className="card bg-base-100 shadow border border-base-300" aria-labelledby={`friends-${kind}`}>
      <div className="card-body gap-3">
        <h2 id={`friends-${kind}`} className="text-xl font-semibold">
          {title} <span className="badge badge-ghost align-middle">{state.total}</span>
        </h2>
        {state.error ? <div role="alert" className="alert alert-error text-sm">{state.error}</div> : null}
        {state.loading ? <p aria-live="polite">Loading…</p> : null}
        {!state.loading && !state.error && state.items.length === 0 ? <p className="text-base-content/70">{emptyText}</p> : null}

        <ul className="divide-y divide-base-300">
          {state.items.map((item) => {
            const href = friendProfileHref(item)
            const name = friendName(item)
            return (
              <li key={item.userId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  {href ? <Link href={href} className="link link-hover font-medium break-words">{name}</Link> : <span className="font-medium break-words">{name}</span>}
                  {item.username ? <span className="ml-2 text-sm text-base-content/60">@{item.username}</span> : null}
                  {presenceLabel(item) ? (
                    <span className={`ml-2 badge badge-sm ${item.online === true ? "badge-success" : "badge-ghost"}`}>{presenceLabel(item)}</span>
                  ) : null}
                </div>
                <div className="flex gap-2">
                  {actions.map((action) => (
                    <button
                      key={action.action}
                      type="button"
                      disabled={busyUserId === item.userId}
                      onClick={() => onAction(action, item)}
                      aria-label={`${action.label}: ${name}`}
                      className={`btn btn-sm ${action.primary ? "btn-primary" : "btn-outline"}`}
                    >
                      {action.label}
                    </button>
                  ))}
                </div>
              </li>
            )
          })}
        </ul>

        {pages > 1 ? (
          <div className="join justify-center">
            <button type="button" className="join-item btn btn-sm" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous page</button>
            <span className="join-item btn btn-sm btn-ghost no-animation">Page {page} of {pages}</span>
            <button type="button" className="join-item btn btn-sm" disabled={page >= pages} onClick={() => setPage((current) => current + 1)}>Next page</button>
          </div>
        ) : null}
      </div>
    </section>
  )
}
