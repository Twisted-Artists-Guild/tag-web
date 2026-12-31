"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/router"
import { useSession } from "next-auth/react"
import { friendControls, friendRequest, friendsErrorMessage, friendStatusUrl, statusAfter } from "@/utils/friends"

/**
 * Add friend / Request sent / Accept or Decline / Friends, for one other member. Hidden on the member's own profile.
 *
 * @param {number} props.targetUserId - The other member
 * @param {string} [props.name] - Their name, used in the confirmation and screen reader labels
 */
export default function FriendButton({ targetUserId, name = "", className = "" }) {
  const { status: sessionStatus } = useSession()
  const router = useRouter()
  const signedIn = sessionStatus === "authenticated"
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    if (!signedIn) return undefined
    let cancelled = false
    fetch(friendStatusUrl(targetUserId), { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("status"))))
      .then((data) => !cancelled && setStatus(data?.status ?? "None"))
      .catch(() => !cancelled && setStatus("Unknown"))
    return () => {
      cancelled = true
    }
  }, [signedIn, targetUserId])

  const run = useCallback(async (action) => {
    setBusy(true)
    setError("")
    const before = status
    setStatus(statusAfter(action))
    try {
      const { url, options } = friendRequest(action, targetUserId)
      const response = await fetch(url, options)
      if (!response.ok) throw new Error(friendsErrorMessage(response.status, await response.text().catch(() => "")))
    } catch (failure) {
      setStatus(before)
      setError(failure?.message || friendsErrorMessage(0, ""))
    } finally {
      setBusy(false)
    }
  }, [status, targetUserId])

  if (sessionStatus === "loading") return null
  const effective = signedIn ? status : "None"
  const controls = friendControls(effective)
  if (!controls) return null

  const handleClick = (item) => {
    if (!signedIn) {
      router.push(`/api/auth/signin?callbackUrl=${encodeURIComponent(router.asPath)}`)
      return
    }
    if (item.confirm && !window.confirm(`Remove ${name || "this member"} from your friends?`)) return
    run(item.action)
  }

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      {controls.label ? <span className="badge badge-outline">{controls.label}</span> : null}
      {controls.actions.map((item) => (
        <button
          key={item.action}
          type="button"
          disabled={busy}
          onClick={() => handleClick(item)}
          aria-label={`${item.label}${name ? `: ${name}` : ""}`}
          className={`btn btn-sm ${item.primary ? "btn-primary" : "btn-outline"}`}
        >
          {item.label}
        </button>
      ))}
      {error ? <span role="alert" className="text-xs text-error">{error}</span> : null}
    </div>
  )
}
