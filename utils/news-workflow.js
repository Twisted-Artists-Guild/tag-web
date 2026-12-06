import { hasUnsafeBlobPath } from "./venue-media.js"

export async function newsRequest(path, options = {}) {
  const response = await fetch(`/api/news${path}`, {
    ...options,
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers },
  })
  if (!response.ok) {
    const data = response.headers.get("content-type")?.includes("json") ? await response.json() : null
    const validationErrors = data?.errors ? Object.values(data.errors).flat().join(" ") : ""
    throw new Error(validationErrors || data?.title || data?.message || `News request failed (${response.status}).`)
  }
  return response.json()
}

export function newsIdentity(value) {
  const parts = String(value).split(":")
  const [type, rawId] = parts
  const id = Number(rawId)
  if (parts.length !== 2 || !["user", "artist"].includes(type) || !Number.isInteger(id) || id <= 0) {
    throw new Error("Choose a valid user or artist identity.")
  }
  return { type, id }
}

export function newsActions(story, access) {
  const own = story.createdByUserID === access.userID
  return {
    canEdit: (story.status === "draft" && own && access.canCreate)
      || (["in-review", "published", "archived"].includes(story.status) && access.canEdit),
    canSubmit: story.status === "draft" && own && access.canCreate,
    canReturn: story.status === "in-review" && access.canEdit,
    canPublish: ["in-review", "archived"].includes(story.status) && access.canEdit && access.canPublish,
    canArchive: story.status === "published" && access.canPublish,
    canRemove: story.status !== "removed" && access.canPublish,
  }
}

export function canReviewNewsApplication(application, access) {
  return Boolean(access.canReviewApplications
    && (application.userID !== access.userID || access.canReviewOwnApplication))
}

export function newsEditorMedia(items) {
  return items.map((item) => ({
    key: `${item.videoID ? "video" : "picture"}:${item.videoID || item.pictureID}`,
    type: item.videoID ? "video" : "image",
    src: item.videoID ? item.embedUrl || item.url : item.url,
    alt: item.caption || "",
    label: item.caption || `${item.videoID ? "Video" : "Picture"} #${item.videoID || item.pictureID}`,
  }))
}

export function newsMediaRequest(media, revision, editor) {
  const pictureId = (value) => {
    if (value === "" || value == null) return null
    const id = Number(value)
    if (!Number.isInteger(id) || id <= 0) throw new Error("Choose valid media.")
    return id
  }
  const galleryItems = media.galleryItems.map((item) => {
    const pictureID = pictureId(item.pictureID)
    const videoID = pictureId(item.videoID)
    if (Boolean(pictureID) === Boolean(videoID)) throw new Error("Each gallery item needs one picture or video.")
    return { pictureID, videoID, caption: item.caption || null }
  })
  return {
    coverPicID: pictureId(media.coverPicID),
    profilePicID: pictureId(media.profilePicID),
    galleryItems, revision, ...(editor ? { editor } : {}),
  }
}

  export function createNewsMediaAdapter({ id, getRecord, getEditor, onUpdated }) {
    const mediaOf = (record) => ({
      coverPicID: record.story.coverPic?.pictureID || null,
      profilePicID: record.story.profilePic?.pictureID || null,
      galleryItems: record.galleryItems,
    })
    const editorOf = (record) => record.story.status === "in-review" ? newsIdentity(getEditor()) : null
    const update = async (changes) => {
      const record = getRecord()
      const updated = await newsRequest(`/${id}/media`, {
        method: "PUT",
        body: JSON.stringify(newsMediaRequest({ ...mediaOf(record), ...changes }, record.story.revision, editorOf(record))),
      })
      onUpdated(updated)
      return updated
    }
    return {
      async loadGallery() {
        const record = await newsRequest(`/workspace/${id}`)
        return { gallery: { galleryItems: record.galleryItems.map((item, sortOrder) => ({
          pictureID: item.pictureID, videoID: item.videoID, sortOrder,
          picture: item.pictureID ? { url: item.url, thumbnailURL: item.thumbnailUrl } : null,
          video: item.videoID ? { url: item.url, thumbnailURL: item.thumbnailUrl, embedURL: item.embedUrl } : null,
        })) } }
      },
      saveGallery({ items }) {
        const current = getRecord().galleryItems
        return update({ galleryItems: items.map((item) => ({
          pictureID: item.pictureID, videoID: item.videoID,
          caption: current.find((entry) => item.pictureID
            ? entry.pictureID === item.pictureID : entry.videoID === item.videoID)?.caption || null,
        })) })
      },
      setImage(pictureID, kind) {
        if (!["cover", "profile"].includes(kind)) throw new Error("Choose a cover or profile picture.")
        return update({ [kind === "cover" ? "coverPicID" : "profilePicID"]: pictureID })
      },
      async addVideo(payload) {
        const record = getRecord()
        const editor = editorOf(record)
        const updated = await newsRequest(`/${id}/gallery/video`, {
          method: "POST", body: JSON.stringify({ ...payload, revision: record.story.revision, ...(editor ? { editor } : {}) }),
        })
        onUpdated(updated)
        const sortOrder = updated.galleryItems.findIndex((item) => item.embedUrl === payload.embedURL)
        const item = updated.galleryItems[sortOrder]
        if (!item?.videoID) throw new Error("The saved news video was not returned.")
        return { videoID: item.videoID, sortOrder, thumbnailURL: item.thumbnailUrl, url: item.url }
      },
    }
  }

  export function getNewsMediaTarget(blobName, container = "tagpictures") {
    const path = String(blobName || "").trim().replace(/\\/g, "/").replace(/\/{2,}/g, "/").replace(/^\//, "")
    const fullPath = container === "platformpics" ? `platformpics/${path}` : path
    const match = /^platformpics\/news\/([^/]+)(?:\/([^/]+))?(?:\/|$)/i.exec(fullPath)
    return match ? { storyId: Number(match[1]), folder: match[2]?.toLowerCase() || null } : null
  }

  export async function authorizeNewsMediaChange({ req, blobNames, container = "tagpictures", fetchApi }) {
    if (blobNames.some(hasUnsafeBlobPath)) return { ok: false, status: 400, error: "Invalid file path." }
    const targets = blobNames.map((name) => getNewsMediaTarget(name, container)).filter(Boolean)
    if (!targets.length) return { ok: true }
    if (targets.length !== blobNames.length) {
      return { ok: false, status: 403, error: "News media operations must stay within news story folders." }
    }
    if (targets.some((target) => !Number.isSafeInteger(target.storyId) || target.storyId <= 0)) {
      return { ok: false, status: 400, error: "Invalid news story ID." }
    }
    const headers = {
      ...(req.headers?.cookie ? { cookie: req.headers.cookie } : {}),
      ...(req.headers?.authorization ? { Authorization: req.headers.authorization } : {}),
    }
    if (!headers.cookie && !headers.Authorization) return { ok: false, status: 401, error: "Sign in to change news media." }
    let userID
    for (const id of new Set(targets.map((target) => target.storyId))) {
      try {
        const response = await fetchApi(`/news/${id}/media/access`, { headers })
        if (!response.ok) return { ok: false, status: response.status, error: "This news story's media cannot be changed by your account in its current state." }
        const access = await response.json()
        if (access.canManage !== true || !Number.isSafeInteger(access.userID) || access.userID <= 0) {
          console.error("Invalid news media access response.")
          return { ok: false, status: 503, error: "Unable to verify news media access." }
        }
        userID = access.userID
      } catch (error) {
        console.error("Failed to check news media access:", error)
        return { ok: false, status: 503, error: "Unable to verify news media access." }
      }
    }
    return { ok: true, userID }
  }

