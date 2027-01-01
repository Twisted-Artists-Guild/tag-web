/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/
"use client"



import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react"
import { useSession, signIn, signOut } from "next-auth/react"
import Link from "next/link"
import Image from "next/image"
import { Building2, LayoutDashboard, LogOut, MapPin, Repeat2, Settings, Shield, SlidersHorizontal, User, Users } from "lucide-react"

import ContextSwitcher, { RESERVED_ROLE_COLORS } from "@/components/Header/ContextSwitcher"
import PalettePicker from "@/components/Header/PalettePicker"
import { stripHtmlText } from "@/components/security/sanitize"
import { getArtistRegistrationProgress, getNextArtistJoinStep } from "@/utils/onboarding/artistWorkflow"
import { getUserRegistrationProgress } from "@/utils/onboarding/userWorkflow"
import { getVendorRegistrationProgress } from "@/utils/onboarding/vendorWorkflow"
import { getVenueRegistrationProgress } from "@/utils/onboarding/venueWorkflow"

const ROLE_CONTEXT_ORDER = ["moderator", "staff", "admin"]
const ORDER_BASED_CONTEXT_COLORS = [
  "#3B82F6",
  "#14B8A6",
  "#F59E0B",
  "#8B5CF6",
  "#F43F5E",
  "#22C55E",
  "#EF4444",
  "#0EA5E9",
]
const DEFAULT_CONTEXT_COLOR_SCHEMA = {
  user: "#3B82F6",
  artist: "#14B8A6",
  moderator: "#EA580C",
  staff: "#F43F5E",
  admin: "#DC2626",
  business: "#F59E0B",
  collective: "#8B5CF6",
}

function getDefaultContextColor(type) {
  const normalizedType = String(type || "").toLowerCase()
  return DEFAULT_CONTEXT_COLOR_SCHEMA[normalizedType] || "#3B82F6"
}

async function loadActiveEntityProfileImage(entityType, entityId) {
  if (!entityType || !entityId) return ""

  const profilePrefix = `platformpics/${entityType}/${entityId}/profile/`
  const query = new URLSearchParams({
    container: "tagpictures",
    startPrefix: profilePrefix,
    prefix: profilePrefix,
  })

  try {
    const response = await fetch(`/api/image/list?${query.toString()}`)
    if (!response.ok) return ""
    const data = await response.json()
    const files = Array.isArray(data?.files) ? data.files : []
    const activeFile = files.sort((left, right) => new Date(right.lastModified || 0) - new Date(left.lastModified || 0))[0]
    return activeFile?.url || ""
  } catch {
    return ""
  }
}

function mapLinkedArtistToContext(artist) {
  const rawId = artist?.artistID ?? artist?.ArtistID ?? artist?.path ?? artist?.Path ?? "unknown"
  const path = String(artist?.path ?? artist?.Path ?? "").trim().toLowerCase()
  const avatarUrl =
    artist?.profilePic?.url ||
    artist?.profilePic?.URL ||
    artist?.ProfilePic?.url ||
    artist?.ProfilePic?.URL ||
    (typeof artist?.profilePic === "string" ? artist.profilePic : "") ||
    artist?.profilePicUrl ||
    artist?.profilepicurl ||
    artist?.ProfilePicUrl ||
    artist?.profilePicURL ||
    artist?.ProfilePicURL ||
    artist?.profilePicture?.url ||
    artist?.profilePicture?.URL ||
    artist?.ProfilePicture?.url ||
    artist?.ProfilePicture?.URL ||
    artist?.imageUrl ||
    artist?.ImageUrl ||
    ""

  return {
    id: `artist-${rawId}`,
    rawId,
    path,
    label: artist?.title ?? artist?.Title ?? "Untitled Artist",
    type: "artist",
    avatarUrl,
    color: getDefaultContextColor("artist"),
    unreadCount: 0,
    needsAttention: false,
  }
}

function mapLinkedVendorToContext(vendor) {
  const vendorId = vendor?.vendorID ?? vendor?.VendorID ?? vendor?.id ?? "unknown"
  return {
    id: `vendor-${vendorId}`,
    rawId: vendorId,
    path: String(vendor?.path ?? vendor?.Path ?? vendor?.slug ?? vendor?.Slug ?? "").trim().toLowerCase(),
    label: vendor?.title ?? vendor?.Title ?? vendor?.name ?? vendor?.Name ?? vendor?.companyName ?? vendor?.CompanyName ?? "Untitled Vendor",
    type: "vendor",
    avatarUrl:
      vendor?.profilePic?.url ||
      vendor?.profilePic?.URL ||
      vendor?.logoUrl ||
      "",
    color: getDefaultContextColor("business"),
    unreadCount: 0,
    needsAttention: false,
  }
}

function mapLinkedVenueToContext(venue) {
  const venueId = venue?.venueID ?? venue?.VenueID ?? venue?.id ?? "unknown"
  return {
    id: `venue-${venueId}`,
    // The comment API needs the numeric venue id to prove ownership and show the venue as the author.
    rawId: venueId,
    path: String(venue?.path ?? venue?.Path ?? venue?.slug ?? venue?.Slug ?? "").trim().toLowerCase(),
    label: venue?.title ?? venue?.Title ?? venue?.name ?? venue?.Name ?? "Untitled Venue",
    type: "venue",
    avatarUrl:
      venue?.profilePic?.url ||
      venue?.profilePic?.URL ||
      venue?.logoPic?.url ||
      venue?.logoPic?.URL ||
      venue?.logoUrl ||
      "",
    color: getDefaultContextColor("collective"),
    unreadCount: 0,
    needsAttention: false,
  }
}

function mapRoleToContext(roleName, sessionUser, uploadedImage = "") {
  const normalizedRole = String(roleName || "").toLowerCase()
  return {
    id: `role-${normalizedRole}`,
    label: `TAG ${normalizedRole.charAt(0).toUpperCase()}${normalizedRole.slice(1)}`,
    type: normalizedRole,
    avatarUrl: uploadedImage || sessionUser?.image || "",
    color: RESERVED_ROLE_COLORS[normalizedRole] || getDefaultContextColor(normalizedRole),
    unreadCount: 0,
    needsAttention: false,
  }
}

function resolveFullName(sessionUser, userProfile) {
  const profileFirstName = userProfile?.firstName || userProfile?.FirstName || userProfile?.firstname || ""
  const profileLastName = userProfile?.famName || userProfile?.FamName || userProfile?.lastName || userProfile?.LastName || userProfile?.lastname || ""
  const profileFullName = `${profileFirstName} ${profileLastName}`.trim()

  if (profileFullName) {
    return profileFullName
  }

  return sessionUser?.name || sessionUser?.email || "User"
}

function buildBaseUserContext(sessionUser, userProfile, activeProfileImage) {
  const fullName = resolveFullName(sessionUser, userProfile)
  const email = sessionUser?.email || ""

  return {
    id: "user-primary",
    label: fullName,
    subtitle: email,
    type: "user",
    avatarUrl:
      activeProfileImage ||
      userProfile?.profilePic?.url ||
      userProfile?.profilePic?.URL ||
      userProfile?.profilePicture?.url ||
      userProfile?.profilePicture?.URL ||
      sessionUser?.image ||
      "",
    color: getDefaultContextColor("user"),
    unreadCount: 0,
    needsAttention: false,
  }
}

function toPositiveInteger(value) {
  const parsed = Number(value || 0)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function normalizeStep(rawStep, fallback = 3, min = 3, max = 7) {
  const parsed = Number(rawStep || fallback)
  if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
    return parsed
  }

  return fallback
}

function getPublishFlag(entity) {
  if (!entity) return false
  if (entity.isPublished === undefined && entity.IsPublished === undefined) {
    // If backend payload omits isPublished status, treat existing linked record as published
    return true
  }
  return Boolean(entity.isPublished || entity.IsPublished)
}

function buildJoinHrefFromProgress(type, progress) {
  const slug = String(progress?.slug || "").trim().toLowerCase()
  const entityId = toPositiveInteger(progress?.entityId)

  if (!slug) {
    return `/join/${type}`
  }

  const maxStep = type === "artist" || type === "venue" ? 8 : 7
  const step = normalizeStep(progress?.currentStep, 3, 3, maxStep)
  if (type === "vendor" || type === "venue") {
    const idSegment = entityId ? `&id=${encodeURIComponent(String(entityId))}` : ""
    return `/join/${type}/${encodeURIComponent(slug)}?step=${step}${idSegment}`
  }

  return `/join/${type}/${encodeURIComponent(slug)}?step=${step}`
}

function formatStepCaption(progress, fallbackStep = 3) {
  const step = normalizeStep(progress?.currentStep, fallbackStep, 2, 7)
  return `Continue at step ${step}`
}

export default function LoginProfile({
  className = "",
  isOpen: controlledIsOpen,
  onToggle,
  onContextSnapshotChange,
  activeContextId: controlledActiveContextId,
  onActiveContextChange,
}) {
  const { data: session } = useSession()
  const menuId = useId()
  const [internalIsOpen, setInternalIsOpen] = useState(false)
  const [isContextWindowOpen, setIsContextWindowOpen] = useState(false)
  const [artistContexts, setArtistContexts] = useState([])
  const [linkedArtists, setLinkedArtists] = useState([])
  const [artistWorkspacesError, setArtistWorkspacesError] = useState("")
  const [vendorContexts, setVendorContexts] = useState([])
  const [venueContexts, setVenueContexts] = useState([])
  const [userProfile, setUserProfile] = useState(null)
  const [activeUserProfileImage, setActiveUserProfileImage] = useState("")
  const [pendingOnboardingItems, setPendingOnboardingItems] = useState([])
  const [entityPortals, setEntityPortals] = useState({ vendor: [], venue: [], vendorLinked: false, venueLinked: false })
  const [isLoadingEntities, setIsLoadingEntities] = useState(true)
  const [internalActiveContextId, setInternalActiveContextId] = useState(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = window.localStorage.getItem("tag:activeContextId")
        if (saved) return saved
      } catch {}
    }
    return "user-primary"
  })
  const [contextColorOverrides, setContextColorOverrides] = useState({})
  const [sessionOrderColorMap, setSessionOrderColorMap] = useState({})
  const isControlled = typeof controlledIsOpen === "boolean" && typeof onToggle === "function"
  const isOpen = isControlled ? controlledIsOpen : internalIsOpen
  const selectedActiveContextId = controlledActiveContextId ?? internalActiveContextId

  const updateActiveContextId = (nextContextId) => {
    if (controlledActiveContextId === undefined) {
      setInternalActiveContextId(nextContextId)
    }

    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem("tag:activeContextId", nextContextId)
      }
    } catch (error) {
      console.error("Unable to save active context ID:", error.message)
    }

    onActiveContextChange?.(nextContextId)
  }

  const roleContexts = useMemo(() => {
    const roleList = Array.isArray(session?.user?.roles) ? session.user.roles : []
    return ROLE_CONTEXT_ORDER
      .filter((roleName) => roleList.includes(roleName))
      .map((roleName) => mapRoleToContext(roleName, session?.user, activeUserProfileImage))
  }, [session, activeUserProfileImage])

  const artistWorkspaces = useMemo(() => {
    const workspaces = new Map()
    for (const artist of linkedArtists) {
      if (!getPublishFlag(artist)) continue
      const context = mapLinkedArtistToContext(artist)
      if (!workspaces.has(context.id)) {
        workspaces.set(context.id, {
          id: context.id,
          path: stripHtmlText(context.path),
          label: stripHtmlText(context.label) || "Untitled Artist",
        })
      }
    }
    return Array.from(workspaces.values())
  }, [linkedArtists])

  const roleList = Array.isArray(session?.user?.roles) ? session.user.roles : []
  const showArtistDashboard = linkedArtists.length > 0
    || pendingOnboardingItems.some((item) => item.type === "artist")
    || roleList.includes("artist") || roleList.includes("staff") || roleList.includes("admin")
  const showStaffDashboard = roleList.includes("staff") || roleList.includes("admin")
  const showModeratorDashboard = roleList.includes("moderator") || roleList.includes("admin")
  const entityDashboardGroups = [
    { type: "vendor", label: "Vendor Dashboard", Icon: Building2, linked: entityPortals.vendorLinked, workspaces: entityPortals.vendor },
    { type: "venue", label: "Venue Dashboard", Icon: MapPin, linked: entityPortals.venueLinked, workspaces: entityPortals.venue },
  ].filter((group) => group.linked || pendingOnboardingItems.some((item) => item.type === group.type))

  const baseContexts = useMemo(() => {
    if (!session?.user) {
      return []
    }

    return [
      buildBaseUserContext(session.user, userProfile, activeUserProfileImage),
      ...artistContexts,
      ...vendorContexts,
      ...venueContexts,
      ...roleContexts,
    ]
  }, [activeUserProfileImage, artistContexts, vendorContexts, venueContexts, roleContexts, session, userProfile])

  const availableContexts = useMemo(() => {
    return baseContexts.map((context, index) => {
      const roleType = String(context.type || "").toLowerCase()
      const isCoreRole = ["admin", "moderator", "staff"].includes(roleType)
      const coreDefault = RESERVED_ROLE_COLORS[roleType] || context.color

      const chosenColor =
        contextColorOverrides[context.id] ||
        (isCoreRole
          ? coreDefault
          : sessionOrderColorMap[context.id] ||
            ORDER_BASED_CONTEXT_COLORS[index % ORDER_BASED_CONTEXT_COLORS.length] ||
            context.color)

      return {
        ...context,
        color: chosenColor,
      }
    })
  }, [baseContexts, contextColorOverrides, sessionOrderColorMap])

  const activeContext = useMemo(() => {
    if (availableContexts.length === 0) {
      return null
    }

    return availableContexts.find((context) => context.id === selectedActiveContextId) || availableContexts[0]
  }, [availableContexts, selectedActiveContextId])

  const activeAvatarSrc = useMemo(() => {
    if (!activeContext) {
      return session?.user?.image || "/images/default-avatar.png"
    }

    if (activeContext.avatarUrl) {
      return activeContext.avatarUrl
    }

    if (activeContext.type === "user") {
      return session?.user?.image || "/images/default-avatar.png"
    }

    return "/blank_image.png"
  }, [activeContext, session?.user?.image])

  useEffect(() => {
    const userId = session?.user?.id
    if (!userId) {
      setActiveUserProfileImage("")
      return undefined
    }

    let cancelled = false
    const profilePrefix = `platformpics/user/${userId}/profile/`
    const refreshProfileImage = async () => {
      try {
        const query = new URLSearchParams({
          container: "tagpictures",
          startPrefix: profilePrefix,
          prefix: profilePrefix,
        })
        const response = await fetch(`/api/image/list?${query.toString()}`)
        if (!response.ok) return
        const data = await response.json()
        const files = Array.isArray(data?.files) ? data.files : []
        const activeFile = files.sort((left, right) => new Date(right.lastModified || 0) - new Date(left.lastModified || 0))[0]
        if (!cancelled) setActiveUserProfileImage(activeFile?.url || "")
      } catch {
        if (!cancelled) setActiveUserProfileImage("")
      }
    }

    const handleProfilePictureUpdated = (event) => {
      const { entityId, entityType, imageUrl } = event.detail || {}
      if (entityType === "user" && String(entityId) === String(userId)) {
        if (imageUrl) setActiveUserProfileImage(imageUrl)
        refreshProfileImage()
        return
      }

      if (entityType === "artist" && imageUrl) {
        setArtistContexts((contexts) => contexts.map((context) => (
          String(context.rawId) === String(entityId)
            ? { ...context, avatarUrl: imageUrl }
            : context
        )))
        loadActiveEntityProfileImage("artist", entityId).then((storedImage) => {
          if (!cancelled && storedImage) {
            setArtistContexts((contexts) => contexts.map((context) => (
              String(context.rawId) === String(entityId)
                ? { ...context, avatarUrl: storedImage }
                : context
            )))
          }
        })
      }
    }

    refreshProfileImage()
    window.addEventListener("entity-profile-picture-updated", handleProfilePictureUpdated)
    return () => {
      cancelled = true
      window.removeEventListener("entity-profile-picture-updated", handleProfilePictureUpdated)
    }
  }, [session?.user?.id])

  useEffect(() => {
    if (typeof window === "undefined" || !activeContext?.id) {
      return
    }

    try {
      window.localStorage.setItem("tag:activeContextAvatarUrl", activeAvatarSrc)
    } catch (error) {
      console.error("Unable to save active context avatar:", error.message)
    }
  }, [activeAvatarSrc, activeContext?.id])

  useEffect(() => {
    if (typeof window === "undefined" || availableContexts.length === 0) {
      return
    }

    try {
      const colorMap = {}
      availableContexts.forEach((ctx) => {
        if (ctx.id && ctx.color) {
          colorMap[ctx.id] = ctx.color
          if (ctx.rawId) {
            colorMap[`${ctx.type}-${ctx.rawId}`] = ctx.color
          }
          if (ctx.path) {
            colorMap[`${ctx.type}-${ctx.path}`] = ctx.color
            colorMap[ctx.path] = ctx.color
          }
        }
      })
      window.localStorage.setItem("tag:profileColors", JSON.stringify(colorMap))
      window.localStorage.setItem("tag:availableContexts", JSON.stringify(availableContexts))
      window.dispatchEvent(new Event("tag:contexts-updated"))
    } catch (error) {
      console.error("Unable to save profile context data:", error.message)
    }
  }, [availableContexts])

  useEffect(() => {
    if (!session?.user?.id) {
      return
    }

    let isMounted = true

    const loadPersistedColorOverrides = async () => {
      // 1. Try local storage first for fast initial load
      try {
        const persistedOverrides = window.localStorage.getItem("tag:contextColorOverrides")
        if (persistedOverrides) {
          const parsed = JSON.parse(persistedOverrides)
          if (parsed && typeof parsed === "object") {
            setContextColorOverrides(parsed)
          }
        }
      } catch (error) {
        console.error("Unable to load local context color overrides:", error.message)
      }

      // 2. Load preferences from DB to sync across devices/sessions
      try {
        const res = await fetch(`/api/userpreference/by-user/${session.user.id}`)
        if (res.ok) {
          const prefData = await res.json()
          const dbOverridesJson = prefData?.contextColorOverrides || prefData?.ContextColorOverrides
          if (dbOverridesJson && isMounted) {
            const dbMap = typeof dbOverridesJson === "string" ? JSON.parse(dbOverridesJson) : dbOverridesJson
            if (dbMap && typeof dbMap === "object") {
              setContextColorOverrides((prev) => ({
                ...prev,
                ...dbMap,
              }))
            }
          }
        }
      } catch (error) {
        // Soft fail if DB preferences table row doesn't exist yet
      }
    }

    loadPersistedColorOverrides()

    return () => {
      isMounted = false
    }
  }, [session?.user?.id])

  const saveColorOverrideToDb = async (nextOverrides) => {
    if (!session?.user?.id) return
    try {
      // First fetch user's existing preference record
      const prefRes = await fetch(`/api/userpreference/by-user/${session.user.id}`)
      let existingPref = {}
      if (prefRes.ok) {
        existingPref = await prefRes.json()
      }

      const prefId = existingPref?.userPreferenceID || existingPref?.UserPreferenceID || 0
      const payload = {
        // Spread existing preference fields to satisfy required validation (e.g. themePreference, metricOrImperial)
        themePreference: existingPref?.themePreference || existingPref?.ThemePreference || "tag-theme",
        metricOrImperial: existingPref?.metricOrImperial || existingPref?.MetricOrImperial || "Metric",
        ...existingPref,
        ...(prefId > 0 ? { userPreferenceID: prefId, UserPreferenceID: prefId } : {}),
        userID: Number(session.user.id),
        UserID: Number(session.user.id),
        contextColorOverrides: JSON.stringify(nextOverrides),
        ContextColorOverrides: JSON.stringify(nextOverrides),
      }

      const method = prefId > 0 ? "PUT" : "POST"
      const url = prefId > 0 ? `/api/userpreference/${prefId}` : `/api/userpreference`

      await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
    } catch (error) {
      console.error("Unable to save context color overrides to DB:", error.message)
    }
  }

  useEffect(() => {
    if (baseContexts.length === 0) {
      return
    }

    setSessionOrderColorMap((currentMap) => {
      const nextMap = { ...currentMap }
      let didChange = false

      baseContexts.forEach((context, index) => {
        if (!nextMap[context.id]) {
          nextMap[context.id] = ORDER_BASED_CONTEXT_COLORS[index % ORDER_BASED_CONTEXT_COLORS.length]
          didChange = true
        }
      })

      const validIds = new Set(baseContexts.map((context) => context.id))
      Object.keys(nextMap).forEach((contextId) => {
        if (!validIds.has(contextId)) {
          delete nextMap[contextId]
          didChange = true
        }
      })

      return didChange ? nextMap : currentMap
    })
  }, [baseContexts])

  useEffect(() => {
    if (isLoadingEntities) {
      return
    }

    onContextSnapshotChange?.({
      activeContext,
      availableContexts,
    })
  }, [isLoadingEntities, activeContext, availableContexts, onContextSnapshotChange])

  useEffect(() => {
    if (!session?.user?.id) {
      setArtistContexts([])
      setLinkedArtists([])
      setArtistWorkspacesError("")
      setVendorContexts([])
      setVenueContexts([])
      setUserProfile(null)
      setPendingOnboardingItems([])
      setEntityPortals({ vendor: [], venue: [], vendorLinked: false, venueLinked: false })
      return
    }

    let isMounted = true

    const loadLinkedEntitiesAndUser = async () => {
      try {
        const artistProgress = getArtistRegistrationProgress?.() || null
        const userProgress = getUserRegistrationProgress?.() || null
        const vendorProgress = getVendorRegistrationProgress?.() || null
        const venueProgress = getVenueRegistrationProgress?.() || null

        const userIdNum = Number(session.user.id)

        const [artistResponse, userResponse, vendorLinksResponse, venueLinksResponse] = await Promise.all([
          fetch(`/api/linker_usertoartist/byUserID/${session.user.id}`),
          fetch(`/api/user-details/${session.user.id}/private`),
          fetch(`/api/linker_vendortouser`),
          fetch(`/api/linker_usertovenue/byUserID/${session.user.id}`),
        ])

        const payload = artistResponse.ok ? await artistResponse.json() : []
        const userPayload = userResponse.ok ? await userResponse.json() : null
        const vendorLinksRaw = vendorLinksResponse.ok ? await vendorLinksResponse.json() : []
        const venueLinksRaw = venueLinksResponse.ok ? await venueLinksResponse.json() : []

        const artistList = Array.isArray(payload) ? payload : []
        const navigationFailures = []
        for (const [label, response, data] of [
          ["Artist", artistResponse, payload],
          ["Vendor", vendorLinksResponse, vendorLinksRaw],
          ["Venue", venueLinksResponse, venueLinksRaw],
        ]) {
          if (!response.ok || !Array.isArray(data)) {
            console.error(`Unable to load ${label.toLowerCase()} workspaces:`, response.status)
            navigationFailures.push(`${label} workspaces are unavailable.`)
          }
        }
        if (!userResponse.ok) {
          console.error("Unable to load user application status:", userResponse.status)
          navigationFailures.push("User application status is unavailable.")
        }
        if (isMounted) {
          setLinkedArtists(artistList)
          setArtistWorkspacesError(navigationFailures.join(" "))
        }
        const publishedArtistMap = new Map()

        artistList.forEach((artist) => {
          if (!getPublishFlag(artist)) {
            return
          }

          const artistId = artist?.artistID ?? artist?.ArtistID ?? artist?.path ?? artist?.Path
          if (artistId && !publishedArtistMap.has(artistId)) {
            publishedArtistMap.set(artistId, artist)
          }
        })

        const artistCtxs = await Promise.all(
          Array.from(publishedArtistMap.values()).map(async (artist) => {
            let enriched = { ...artist }
            const hasPic =
              artist?.profilePic?.url ||
              artist?.profilePic?.URL ||
              artist?.ProfilePic?.url ||
              artist?.profilePicUrl
            if (!hasPic && (artist.path || artist.Path)) {
              const slug = String(artist.path || artist.Path).trim().toLowerCase()
              try {
                const pRes = await fetch(`/api/artist/${slug}/profile`)
                if (pRes.ok) {
                  const pData = await pRes.json()
                  const pObj = pData?.profilePic || pData?.artist?.profilePic
                  if (pObj) {
                    enriched.profilePic = pObj
                  }
                }
              } catch {}
            }
            const artistContext = mapLinkedArtistToContext(enriched)
            const storedProfileImage = await loadActiveEntityProfileImage("artist", artistContext.rawId)
            return {
              ...artistContext,
              avatarUrl: storedProfileImage || artistContext.avatarUrl,
            }
          })
        )

        // Resolve published vendor contexts
        const linkedVendorIds = Array.from(
          new Set(
            (Array.isArray(vendorLinksRaw) ? vendorLinksRaw : [])
              .filter((row) => Number(row?.userID || row?.UserID || row?.userId || row?.UserId || 0) === userIdNum)
              .map((row) => Number(row?.vendorID || row?.VendorID || row?.vendorId || row?.VendorId || 0))
              .filter((val) => Number.isFinite(val) && val > 0)
          )
        )

        const resolvedVendors = await Promise.all(
          linkedVendorIds.map(async (vId) => {
            try {
              const res = await fetch(`/api/vendor/byID/${vId}`)
              if (!res.ok) throw new Error(`Vendor ${vId} lookup failed: ${res.status}`)
              const vData = await res.json()
              return { ...vData, vendorID: vData?.vendorID ?? vData?.VendorID ?? vId }
            } catch (error) {
              console.error("Unable to load linked vendor:", error.message)
              return null
            }
          })
        )
        const vendorRows = resolvedVendors.filter(Boolean)
        const vendorCtxs = vendorRows.filter(getPublishFlag).map(mapLinkedVendorToContext)
        const venueRows = Array.isArray(venueLinksRaw) ? venueLinksRaw : []

        // Resolve published venue contexts. Drafts and blocked venues cannot post, so they stay out of the switcher.
        const venueCtxs = await Promise.all(
          venueRows
            .filter((venue) => getPublishFlag(venue) && !(venue?.isModerationBlocked || venue?.IsModerationBlocked))
            .map(async (venue) => {
              const venueContext = mapLinkedVenueToContext(venue)
              const storedProfileImage = await loadActiveEntityProfileImage("venue", venueContext.rawId)
              return { ...venueContext, avatarUrl: storedProfileImage || venueContext.avatarUrl }
            })
        )

        const pendingRows = []
        const userIsPublished = getPublishFlag(userPayload)
        if (userResponse.ok && userPayload && !userIsPublished) {
          pendingRows.push({
            id: "pending-user",
            type: "user",
            label: resolveFullName(session.user, userPayload),
            href: buildJoinHrefFromProgress("user", {
              ...userProgress,
              slug: userPayload?.username ?? userPayload?.Username ?? userProgress?.slug,
            }),
            caption: formatStepCaption(userProgress, 3),
          })
        }

        for (const artist of artistList.filter((row) => !getPublishFlag(row))) {
            const artistId = toPositiveInteger(artist?.artistID || artist?.ArtistID)
            const artistSlug = String(artist?.path || artist?.Path || "").trim().toLowerCase()
            const artistTitle = mapLinkedArtistToContext(artist).label
            const pendingId = `pending-artist-${artistId || artistSlug || artistTitle}`
            if (pendingRows.some((row) => row.id === pendingId)) continue
            const matchesProgress = (artistId && artistId === toPositiveInteger(artistProgress?.entityId))
              || (artistSlug && artistSlug === String(artistProgress?.slug || "").trim().toLowerCase())
            let nextStep = matchesProgress ? normalizeStep(artistProgress?.currentStep, 3, 3, 8) : 3
            if (artistId && artistSlug) {
              try {
                const [detailsResponse, workflowResponse] = await Promise.all([
                  fetch(`/api/artist/${encodeURIComponent(artistSlug)}`),
                  fetch(`/api/workflows/artist/${artistId}?workflowName=default`),
                ])
                if (!detailsResponse.ok || !workflowResponse.ok) {
                  throw new Error(`Artist application lookup failed: ${detailsResponse.status}/${workflowResponse.status}`)
                }
                const details = await detailsResponse.json()
                const summary = await workflowResponse.json()
                nextStep = getNextArtistJoinStep({ ...artist, ...details }, summary)
              } catch (error) {
                console.error(`Unable to resolve artist ${artistId} application step; opening saved progress or profile details:`, error.message)
              }
            }
            pendingRows.push({
              id: pendingId,
              type: "artist",
              label: artistTitle,
              href: buildJoinHrefFromProgress("artist", { slug: artistSlug, currentStep: nextStep }),
              caption: "Complete and publish this artist profile",
            })
        }

        const addEntityApplication = (type, entity, progress) => {
          const context = type === "vendor" ? mapLinkedVendorToContext(entity) : mapLinkedVenueToContext(entity)
          const id = `pending-${context.id}`
          if (getPublishFlag(entity) || pendingRows.some((row) => row.id === id)) return
          const matchesProgress = toPositiveInteger(context.rawId) === toPositiveInteger(progress?.entityId)
            || (context.path && context.path === String(progress?.slug || "").trim().toLowerCase())
          pendingRows.push({
            id,
            type,
            label: context.label,
            href: buildJoinHrefFromProgress(type, {
              entityId: context.rawId,
              slug: context.path || (matchesProgress ? progress?.slug : ""),
              currentStep: matchesProgress ? progress?.currentStep : 3,
            }),
            caption: matchesProgress ? formatStepCaption(progress, 3) : "Complete and publish this profile",
          })
        }
        vendorRows.forEach((entity) => addEntityApplication("vendor", entity, vendorProgress))
        venueRows.forEach((entity) => addEntityApplication("venue", entity, venueProgress))

        const checkEntityDraft = async (type, progress, fetchUrlBuilder) => {
          const entityId = toPositiveInteger(progress?.entityId)
          if (!entityId) {
            return
          }
          const linkedRows = type === "vendor" ? vendorRows : venueRows
          if (linkedRows.some((entity) => {
            const context = type === "vendor" ? mapLinkedVendorToContext(entity) : mapLinkedVenueToContext(entity)
            return toPositiveInteger(context?.rawId) === entityId
          })) return

          try {
            const response = await fetch(fetchUrlBuilder(entityId))
            if (!response.ok) throw new Error(`${type} ${entityId} lookup failed: ${response.status}`)
            const entityData = await response.json()
            addEntityApplication(type, entityData, progress)
          } catch (error) {
            console.error(`Unable to resolve pending ${type} application:`, error.message)
          }
        }

        await Promise.all([
          checkEntityDraft("vendor", vendorProgress, (id) => `/api/vendor/byID/${id}`),
          checkEntityDraft("venue", venueProgress, (id) => `/api/venue/byID/${id}`),
        ])

        const artistDraftId = toPositiveInteger(artistProgress?.entityId)
        const artistDraftSlug = String(artistProgress?.slug || "").trim().toLowerCase()
        const hasLinkedArtistMatch = Array.isArray(payload)
          && payload.some((artist) => {
            const artistId = toPositiveInteger(artist?.artistID || artist?.ArtistID)
            const artistPath = String(artist?.path || artist?.Path || "").trim().toLowerCase()
            if (artistDraftId && artistId && artistDraftId === artistId) {
              return true
            }

            return Boolean(artistDraftSlug && artistPath && artistDraftSlug === artistPath)
          })

        if (!hasLinkedArtistMatch && (artistDraftId || artistDraftSlug)) {
          pendingRows.push({
            id: `pending-artist-draft-${artistDraftId || artistDraftSlug}`,
            type: "artist",
            label: artistProgress?.title || artistProgress?.name || artistDraftSlug || "Artist draft",
            href: buildJoinHrefFromProgress("artist", artistProgress),
            caption: formatStepCaption(artistProgress, 3),
          })
        }

        if (isMounted) {
          setArtistContexts(artistCtxs)
          setVendorContexts(vendorCtxs)
          setVenueContexts(venueCtxs)
          setUserProfile(userPayload)
          setPendingOnboardingItems(pendingRows)
          setEntityPortals({
            vendor: vendorCtxs,
            venue: venueRows.filter(getPublishFlag).map(mapLinkedVenueToContext),
            vendorLinked: linkedVendorIds.length > 0,
            venueLinked: venueRows.length > 0,
          })
          setIsLoadingEntities(false)
        }
      } catch (error) {
        console.error("Unable to load linked entities for profile context switcher:", error.message)
        if (isMounted) {
          setArtistWorkspacesError("Artist workspaces are unavailable. Please try again later.")
          setPendingOnboardingItems([])
          setIsLoadingEntities(false)
        }
      }
    }

    setIsLoadingEntities(true)
    setLinkedArtists([])
    setEntityPortals({ vendor: [], venue: [], vendorLinked: false, venueLinked: false })
    setArtistWorkspacesError("")
    loadLinkedEntitiesAndUser()

    return () => {
      isMounted = false
    }
  }, [session?.user])

  useEffect(() => {
    if (isLoadingEntities || availableContexts.length === 0) {
      return
    }

    if (!availableContexts.some((context) => context.id === selectedActiveContextId)) {
      updateActiveContextId(availableContexts[0].id)
    }
  }, [isLoadingEntities, availableContexts, selectedActiveContextId])

  const dropdownRef = useRef(null)
  const menuButtonRef = useRef(null)

  const setOpenValue = useCallback((nextOpen) => {
    if (!nextOpen) {
      setIsContextWindowOpen(false)
    }

    if (isControlled) {
      if (nextOpen !== isOpen) onToggle()
      return
    }
    setInternalIsOpen(nextOpen)
  }, [isControlled, isOpen, onToggle])

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape" && !event.defaultPrevented && (isOpen || isContextWindowOpen)) {
        event.preventDefault()
        setOpenValue(false)
        menuButtonRef.current?.focus()
      }
    }

    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        if (isOpen || isContextWindowOpen) {
          setOpenValue(false)
        }
      }
    }

    document.addEventListener("mousedown", handleClickOutside)
    document.addEventListener("touchstart", handleClickOutside)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
      document.removeEventListener("touchstart", handleClickOutside)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [isOpen, isContextWindowOpen, setOpenValue])

  const renderApplicationLinks = (type) => pendingOnboardingItems
    .filter((item) => item.type === type)
    .map((item) => (
      <li key={item.id}>
        <Link href={item.href} title={item.caption} onClick={() => setOpenValue(false)} className="min-h-11 sm:min-h-0">
          Complete Application - {stripHtmlText(item.label)}
        </Link>
      </li>
    ))

  const handleContextSwitch = (nextContextId) => {
    const isDifferent = nextContextId && nextContextId !== selectedActiveContextId
    updateActiveContextId(nextContextId)
    setOpenValue(false)
    if (isDifferent && typeof window !== "undefined") {
      window.location.reload()
    }
  }

  if (!session) {
    return (
      <button onClick={() => signIn()} className={`btn btn-primary btn-sm ${className}`}>
        Sign In
      </button>
    )
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        ref={menuButtonRef}
        type="button"
        className={`btn btn-ghost btn-circle avatar ${className}`}
        onClick={() => setOpenValue(!isOpen)}
        aria-label="User menu"
        aria-expanded={isOpen}
        aria-controls={menuId}
        style={activeContext?.color ? { boxShadow: `0 0 0 2px ${activeContext.color}66, 0 0 12px ${activeContext.color}88` } : undefined}
      >
        <div className="w-8 rounded-full overflow-hidden">
          <Image
            alt="Active context avatar"
            src={activeAvatarSrc}
            width={32}
            height={32}
          />
        </div>
      </button>

      {isContextWindowOpen && (
        <div className="fixed inset-x-4 top-[var(--tag-sb-top,6rem)] mt-3 z-80 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:w-88">
          <ContextSwitcher
              variant="applet"
              title="Switch Active Context"
              contexts={availableContexts}
              activeContextId={activeContext?.id}
              onChange={(nextContextId) => {
                handleContextSwitch(nextContextId)
              }}
              onColorChange={(contextId, newColor) => {
                setContextColorOverrides((prev) => {
                  const nextMap = { ...prev, [contextId]: newColor }
                  try {
                    if (typeof window !== "undefined") {
                      window.localStorage.setItem("tag:contextColorOverrides", JSON.stringify(nextMap))
                    }
                  } catch (error) {
                    console.error("Unable to save context color overrides to local storage:", error.message)
                  }
                  saveColorOverrideToDb(nextMap)
                  return nextMap
                })
              }}
            />
          </div>
      )}

      {isOpen && (
          <ul id={menuId} aria-label="Account navigation" className="fixed inset-x-4 top-[var(--tag-sb-top,6rem)] mt-2 z-50 max-h-[calc(100dvh-var(--tag-sb-top,6rem)-0.5rem)] overflow-x-hidden overflow-y-auto overscroll-contain touch-pan-y rounded-box bg-base-100 p-2 shadow-lg border border-base-content/10 menu menu-sm [&_a]:min-w-0 [&_a]:whitespace-normal [&_a]:[overflow-wrap:anywhere] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:w-80">
            <li className="menu-title">
              <div className="flex flex-col gap-3 px-1 py-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wide">Active Identity</h2>
                  <button
                    type="button"
                    onClick={() => { setOpenValue(false); signOut() }}
                    aria-label="Sign Out"
                    title="Sign Out"
                    className="btn btn-ghost btn-xs shrink-0 text-error min-h-11 min-w-11 sm:min-h-0 sm:min-w-0"
                  >
                    Sign Out
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <div
                    className="rounded-box border border-base-300 bg-base-200/60 p-2 text-xs text-base-content/80 space-y-1.5 flex-1 min-w-0"
                    style={activeContext?.color ? { borderColor: `${activeContext.color}55` } : undefined}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-base-content/60">Current context</span>
                      <span
                        className="badge badge-xs capitalize"
                        style={
                          activeContext?.color
                            ? { backgroundColor: `${activeContext.color}33`, color: activeContext.color, borderColor: `${activeContext.color}66` }
                            : undefined
                        }
                      >
                        {activeContext?.type || "user"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="avatar">
                        <div
                          className="w-7 rounded-full overflow-hidden border"
                          style={{ borderColor: activeContext?.color || "currentColor" }}
                        >
                          <Image
                            alt={`${activeContext?.label || "Active"} profile avatar`}
                            src={activeAvatarSrc}
                            width={28}
                            height={28}
                          />
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-sm leading-tight truncate">{activeContext?.label || session.user?.name || "User"}</div>
                        <div className="text-[11px] text-base-content/70 truncate">{activeContext?.subtitle || session.user?.email || "No email on record"}</div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsContextWindowOpen((current) => !current)}
                    className="btn btn-xs btn-primary btn-circle mt-1"
                    aria-label="Switch profile context"
                    title="Switch profile context"
                    aria-expanded={isContextWindowOpen}
                  >
                    <Repeat2 className="w-3.5 h-3.5" />
                  </button>
                </div>

              </div>
            </li>
            <li className="border-t border-base-content/10 mt-2 pt-2">
              <h2 className="menu-title text-xs font-semibold uppercase tracking-wide">Dashboard Navigation</h2>
              <ul aria-label="Dashboard navigation" className="ml-0 pl-0 before:hidden">
            <li>
              <Link href="/portal/user" onClick={() => setOpenValue(false)} className="min-h-11 sm:min-h-0">
                <LayoutDashboard className="w-4 h-4" />
                User Dashboard
              </Link>
              <ul aria-label="User dashboard tools">
                {renderApplicationLinks("user")}
                <li>
                  <Link href="/portal/user/profile" onClick={() => setOpenValue(false)} className="min-h-11 sm:min-h-0">
                    <User className="w-4 h-4" />
                    Profile
                  </Link>
                </li>
                <li>
                  <Link href="/portal/user/preferences" onClick={() => setOpenValue(false)} className="min-h-11 sm:min-h-0">
                    <SlidersHorizontal className="w-4 h-4" />
                    Preferences
                  </Link>
                </li>
                <li>
                  <Link href="/portal/user/settings" onClick={() => setOpenValue(false)} className="min-h-11 sm:min-h-0">
                    <Settings className="w-4 h-4" />
                    Settings
                  </Link>
                </li>
              </ul>
            </li>
            {showArtistDashboard ? (
              <li>
                <Link href="/portal/artist" onClick={() => setOpenValue(false)} className="min-h-11 sm:min-h-0">
                  <Users className="w-4 h-4" />
                  Artist Dashboard
                </Link>
                <ul aria-label="Artist workspaces">
                  {renderApplicationLinks("artist")}
                  {artistWorkspaces.map((workspace) => (
                    <li key={workspace.id}>
                      {workspace.path ? (
                        <Link href={`/portal/artist/${encodeURIComponent(workspace.path)}`} onClick={() => setOpenValue(false)} className="min-h-11 sm:min-h-0">
                          {workspace.label}&apos;s Workspace
                        </Link>
                      ) : (
                        <span aria-disabled="true" className="flex-col items-start">
                          <span>{workspace.label}&apos;s Workspace</span>
                          <span className="text-xs">Finish registration to open this workspace.</span>
                        </span>
                      )}
                    </li>
                  ))}
                  {artistWorkspaces.length === 0 && !pendingOnboardingItems.some((item) => item.type === "artist") && !artistWorkspacesError ? (
                    <li><p role="status" className="text-xs text-base-content/70">{isLoadingEntities ? "Loading artist workspaces..." : "No linked artist workspaces yet."}</p></li>
                  ) : null}
                </ul>
              </li>
            ) : null}
            {entityDashboardGroups.map((group) => (
              <li key={group.type}>
                <Link href={`/portal/${group.type}`} onClick={() => setOpenValue(false)} className="min-h-11 sm:min-h-0">
                  <group.Icon className="w-4 h-4" />
                  {group.label}
                </Link>
                <ul aria-label={`${group.type === "vendor" ? "Vendor" : "Venue"} workspaces`}>
                  {renderApplicationLinks(group.type)}
                  {group.workspaces.map((workspace) => (
                    <li key={workspace.id}>
                      {workspace.path ? (
                        <Link href={`/portal/${group.type}/${encodeURIComponent(workspace.path)}`} onClick={() => setOpenValue(false)} className="min-h-11 sm:min-h-0">
                          {stripHtmlText(workspace.label)}&apos;s Workspace
                        </Link>
                      ) : (
                        <span aria-disabled="true">Workspace path is unavailable for {stripHtmlText(workspace.label)}.</span>
                      )}
                    </li>
                  ))}
                  {group.workspaces.length === 0 && !pendingOnboardingItems.some((item) => item.type === group.type) ? (
                    <li><p role="status" className="text-xs text-base-content/70">Workspace details are unavailable. Open the dashboard to view your accounts.</p></li>
                  ) : null}
                </ul>
              </li>
            ))}
            {showModeratorDashboard ? (
              <li>
                <Link href="/portal/staff/moderation" onClick={() => setOpenValue(false)} className="min-h-11 sm:min-h-0">
                  <Shield className="w-4 h-4" />
                  Moderator Dashboard
                </Link>
              </li>
            ) : null}
            {showStaffDashboard ? (
              <li>
                <Link href="/portal/staff" onClick={() => setOpenValue(false)} className="min-h-11 sm:min-h-0">
                  <Shield className="w-4 h-4" />
                  Staff Dashboard
                </Link>
              </li>
            ) : null}
            {artistWorkspacesError ? (
              <li><p role="alert" className="text-xs text-error">{artistWorkspacesError}</p></li>
            ) : null}
              </ul>
            </li>
            <li className="menu-title border-t border-base-content/10 mt-2 pt-2">
              <PalettePicker variant="inline" />
            </li>
          </ul>
        )}
    </div>
  )
}
