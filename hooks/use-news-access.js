import { useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import { newsRequest } from "@/utils/news-workflow"

export default function useNewsAccess() {
  const { data: session, status } = useSession()
  const userId = session?.user?.id
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (status !== "authenticated") return undefined
    let cancelled = false
    newsRequest("/access").then((access) => {
      if (!cancelled) setResult({ userId, access, error: "" })
    }).catch((error) => {
      console.error("Failed to load news access:", error)
      if (!cancelled) setResult({ userId, access: null, error: error.message })
    })
    return () => { cancelled = true }
  }, [status, userId])

  const current = result?.userId === userId ? result : null
  return {
    status,
    access: current?.access,
    error: current?.error,
    loading: status === "loading" || (status === "authenticated" && !current),
  }
}
