"use client"

import { useSession } from "next-auth/react"
import { useEntityProfileImage } from "@/hooks/useEntityProfileImage"
import { pickAvatar } from "@/utils/avatar"

const DEFAULT_AVATAR = "/images/default-avatar.png"

/**
 * The picture to show for one member: the picture they uploaded on TAG, else the sign-in provider's picture, else a default.
 * It updates by itself when the member uploads a new picture (the "entity-profile-picture-updated" event).
 */
export function useUserAvatar({ userId, sessionImage = "", fallback = DEFAULT_AVATAR } = {}) {
  const uploaded = useEntityProfileImage("user", userId)
  return pickAvatar(uploaded, sessionImage, fallback)
}

/** The picture of the signed-in member. */
export default function useCurrentUserAvatar(fallback = DEFAULT_AVATAR) {
  const { data: session } = useSession()
  return useUserAvatar({ userId: session?.user?.id, sessionImage: session?.user?.image, fallback })
}
