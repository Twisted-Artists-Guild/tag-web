"use client"

import { useRouter } from "next/router"
import { useSession } from "next-auth/react"
import { IoStar, IoStarOutline } from "react-icons/io5"
import { useFavorites } from "@/components/favorites/FavoritesContext"
import { favoriteKey, favoriteLabel } from "@/utils/favorites"

/**
 * A star that saves or removes one artist, listing, venue or event as a favorite.
 *
 * @param {"Artist"|"Listing"|"Venue"|"Event"} props.targetType
 * @param {number} props.targetId
 * @param {string} [props.label] - Name of the item, used for the screen reader label
 */
export default function FavoriteButton({ targetType, targetId, label = "", className = "" }) {
  const { data: session } = useSession()
  const router = useRouter()
  const { isFavorite, toggleFavorite, lastError } = useFavorites()
  const key = favoriteKey(targetType, targetId)
  if (!key) return null

  const saved = isFavorite(targetType, targetId)
  const text = favoriteLabel(label, saved)

  const handleClick = () => {
    if (!session?.user) {
      router.push(`/api/auth/signin?callbackUrl=${encodeURIComponent(router.asPath)}`)
      return
    }
    toggleFavorite(targetType, targetId)
  }

  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={handleClick}
        aria-pressed={saved}
        aria-label={text}
        title={text}
        className={`btn btn-ghost btn-xs btn-circle ${saved ? "text-warning" : "text-base-content/60"} ${className}`}
      >
        {saved ? <IoStar className="h-4 w-4" aria-hidden="true" /> : <IoStarOutline className="h-4 w-4" aria-hidden="true" />}
      </button>
      {lastError?.key === key ? <span role="alert" className="text-[10px] normal-case text-error">{lastError.message}</span> : null}
    </span>
  )
}
