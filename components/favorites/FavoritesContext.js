"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react"
import { useSession } from "next-auth/react"
import { favoriteKey, favoriteKeysFromList, favoriteRequest, favoritesErrorMessage, FAVORITES_API, withFavorite } from "@/utils/favorites"

const noop = async () => false
const FavoritesContext = createContext({
  isFavorite: () => false,
  toggleFavorite: noop,
  lastError: null,
  version: 0,
})

/**
 * Holds the signed-in member's favorites so every star on a page reads one shared list (loaded once, not once per card).
 * `version` goes up after each successful change so other parts of the page, such as the navbar, can refresh.
 */
export function FavoritesProvider({ children }) {
  const { status } = useSession()
  const [keys, setKeys] = useState(() => new Set())
  const [lastError, setLastError] = useState(null)
  const [version, setVersion] = useState(0)
  const pending = useRef(new Set())
  const errorTimer = useRef(null)

  const signedIn = status === "authenticated"

  useEffect(() => {
    if (!signedIn) return undefined
    let cancelled = false
    fetch(FAVORITES_API, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : []))
      .then((list) => !cancelled && setKeys(favoriteKeysFromList(list)))
      .catch((error) => console.error("Failed to load favorites:", error))
    return () => {
      cancelled = true
    }
  }, [signedIn])

  useEffect(() => () => window.clearTimeout(errorTimer.current), [])

  const showError = useCallback((key, message) => {
    setLastError({ key, message })
    window.clearTimeout(errorTimer.current)
    errorTimer.current = window.setTimeout(() => setLastError(null), 5000)
  }, [])

  // Signing out hides the saved stars at once; the list is loaded again on the next sign-in.
  const isFavorite = useCallback((type, id) => signedIn && keys.has(favoriteKey(type, id)), [keys, signedIn])

  // Optimistic: the star changes at once and goes back if the API refuses. Returns true when the change was saved.
  // `desired` forces saving (true) or removing (false), for callers such as the navbar that know the intent.
  const toggleFavorite = useCallback(async (type, id, desired) => {
    const key = favoriteKey(type, id)
    if (!key || pending.current.has(key)) return false
    pending.current.add(key)
    const save = typeof desired === "boolean" ? desired : !keys.has(key)
    setKeys((current) => withFavorite(current, key, save))
    setLastError(null)
    try {
      const { url, options } = favoriteRequest(type, id, save)
      const response = await fetch(url, options)
      if (!response.ok) {
        throw new Error(favoritesErrorMessage(response.status, await response.text().catch(() => "")))
      }
      setVersion((current) => current + 1)
      return true
    } catch (error) {
      setKeys((current) => withFavorite(current, key, !save))
      showError(key, error?.message || favoritesErrorMessage(0, ""))
      return false
    } finally {
      pending.current.delete(key)
    }
  }, [keys, showError])

  const value = useMemo(() => ({ isFavorite, toggleFavorite, lastError, version }), [isFavorite, toggleFavorite, lastError, version])
  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>
}

export function useFavorites() {
  return useContext(FavoritesContext)
}
