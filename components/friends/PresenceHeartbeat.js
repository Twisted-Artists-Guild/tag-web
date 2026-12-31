"use client"

import { useEffect } from "react"
import { useSession } from "next-auth/react"
import { HEARTBEAT_INTERVAL_MS, PRESENCE_HEARTBEAT_URL, shouldSendHeartbeat } from "@/utils/presence"

/**
 * Tells the API every minute that the signed-in member is active, so friends can see them online. It sends nothing while the
 * tab is hidden or the member is signed out, and nothing visible is rendered. Failures are ignored: presence is best effort.
 */
export default function PresenceHeartbeat() {
  const { status } = useSession()
  const signedIn = status === "authenticated"

  useEffect(() => {
    if (!signedIn) return undefined
    let lastSentAt
    const send = () => {
      const now = Date.now()
      if (!shouldSendHeartbeat({ now, lastSentAt, visible: document.visibilityState === "visible" })) return
      lastSentAt = now
      fetch(PRESENCE_HEARTBEAT_URL, { method: "POST" }).catch(() => {})
    }
    send()
    const timer = window.setInterval(send, HEARTBEAT_INTERVAL_MS)
    document.addEventListener("visibilitychange", send)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", send)
    }
  }, [signedIn])

  return null
}
