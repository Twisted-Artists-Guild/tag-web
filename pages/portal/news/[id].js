import dynamic from "next/dynamic"
import Link from "next/link"
import { useRouter } from "next/router"
import { useSession } from "next-auth/react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import TagSEO from "@/components/TagSEO"
import PageManagementPanel from "@/components/page-management-panel"
import NewsCard, { NewsCredit } from "@/components/cards/card_news"
import ArticleAnnouncement from "@/components/feed/article-announcement"
import { sanitizeDefaultHtml, stripHtmlText } from "@/components/security/sanitize"
import useNewsAccess from "@/hooks/use-news-access"
import { createNewsMediaAdapter, newsActions, newsEditorMedia, newsIdentity, newsRequest } from "@/utils/news-workflow"

const TiptapEditor = dynamic(() => import("@/components/tiptap/tiptap-editor"), { ssr: false })
const GalleryManager = dynamic(() => import("@/components/gallery/GalleryManager"), {
  ssr: false, loading: () => <p role="status">Loading media manager...</p>,
})

export default function NewsEditor() {
  const router = useRouter()
  const { data: session } = useSession()
  const id = Number(router.query.id)
  const { status, access, loading, error: accessError } = useNewsAccess()
  const [data, setData] = useState(null)
  const [form, setForm] = useState({ title: "", byline: "", body: "" })
  const [mediaActivity, setMediaActivity] = useState({ dirty: {}, busy: {} })
  const updateMediaDirty = useCallback((kind, value) => setMediaActivity((current) => current.dirty[kind] === value
    ? current : { ...current, dirty: { ...current.dirty, [kind]: value } }), [])
  const updateMediaBusy = useCallback((kind, value) => setMediaActivity((current) => current.busy[kind] === value
    ? current : { ...current, busy: { ...current.busy, [kind]: value } }), [])
  const [editorIdentity, setEditorIdentity] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const recordRef = useRef(null)
  const editorRef = useRef("")
  const mediaAdapter = useMemo(() => createNewsMediaAdapter({
    id,
    getRecord: () => recordRef.current,
    getEditor: () => editorRef.current,
    onUpdated: (updated) => {
      recordRef.current = updated
      setData(updated)
    },
  }), [id])
  const editorMedia = useMemo(() => newsEditorMedia(data?.galleryItems || []), [data?.galleryItems])
  const refreshEditorMedia = useCallback(async () => newsEditorMedia((await newsRequest(`/workspace/${id}`)).galleryItems), [id])
  const uploadContext = useMemo(() => ({
    userID: access?.userID, category: "news", entityID: id, container: "tagpictures",
    startPrefix: `platformpics/news/${id}/inline/`, targetPrefix: `platformpics/news/${id}/inline/`,
  }), [access?.userID, id])

  useEffect(() => {
    if (!access || !Number.isInteger(id) || id <= 0) return undefined
    let cancelled = false
    newsRequest(`/workspace/${id}`).then((record) => {
      if (cancelled) return
      recordRef.current = record
      setData(record)
      setMediaActivity({ dirty: {}, busy: {} })
      setForm({ title: record.story.title, byline: record.story.byline, body: record.body })
      editorRef.current = `user:${access.userID}`
      setEditorIdentity(`user:${access.userID}`)
      setError("")
    }).catch((failure) => {
      console.error("Failed to load news editor:", failure)
      if (!cancelled) setError(failure.message)
    })
    return () => { cancelled = true }
  }, [access, id])

  async function save(kind, nextStatus) {
    setBusy(true)
    setError("")
    setMessage("")
    try {
      const isPublic = ["published", "archived"].includes(data.story.status)
      const editor = ["in-review", "published", "archived"].includes(data.story.status) || nextStatus === "published" ? newsIdentity(editorIdentity) : null
      const request = kind === "content" ? { ...form, revision: data.story.revision, ...(editor ? { editor } : {}) }
        : { status: nextStatus, revision: data.story.revision, ...(nextStatus === "published" ? { editor } : {}) }
      const updated = await newsRequest(`/${id}${kind === "content" ? (isPublic ? "/revision" : "") : "/status"}`, {
        method: kind === "status" ? "PATCH" : "PUT", body: JSON.stringify(request),
      })
      recordRef.current = updated
      setData(updated)
      if (kind === "content") setForm({ title: updated.story.title, byline: updated.story.byline, body: updated.body })
      setMessage(kind === "status" ? `Story is now ${updated.story.status}.` : "Story text saved.")
    } catch (failure) {
      console.error("Failed to save news story:", failure)
      setError(failure.message)
    } finally { setBusy(false) }
  }

  const record = data?.story.newsStoryID === id ? data : null
  const invalidId = router.isReady && (!Number.isInteger(id) || id <= 0)
  const actions = record && access ? newsActions(record.story, access) : null
  const contentDirty = record && (form.title !== record.story.title || form.byline !== record.story.byline || form.body !== record.body)
  const dirty = contentDirty || Object.values(mediaActivity.dirty).some(Boolean)
  const mediaBusy = Object.values(mediaActivity.busy).some(Boolean)
  const working = busy || mediaBusy

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <TagSEO metadataProp={{ title: "News story editor", robots: "noindex, nofollow" }} canonicalSlug={`portal/news/${router.query.id || ""}`} />
      {record && actions ? <PageManagementPanel entityType="news" entity={record.story} slug={record.story.path} /> : null}
      <Link href="/portal/news" className="link">Back to editorial hub</Link>
      {loading || (access && !record && !error && !invalidId) ? <p role="status">Loading story...</p> : null}
      {invalidId ? <p role="alert" className="alert alert-error">Invalid news story ID.</p> : null}
      {status === "unauthenticated" ? <Link href={`/api/auth/signin?callbackUrl=${encodeURIComponent(router.asPath)}`} className="btn btn-primary">Sign in to continue</Link> : null}
      {accessError || error ? <p role="alert" className="alert alert-error">{accessError || error}</p> : null}
      {message ? <p role="status" className="alert alert-success">{message}</p> : null}
      {record && actions ? (
        <>
          <header className="space-y-3">
            <h1 className="text-3xl font-bold text-primary">{stripHtmlText(record.story.title)}</h1>
            <span className="badge badge-outline">{record.story.status} / revision {record.story.revision}</span>
            <div className="grid gap-3 sm:grid-cols-2"><NewsCredit credit={record.story.author} label="Written by" /><NewsCredit credit={record.story.editor} label="Edited by" /></div>
            {["published", "archived"].includes(record.story.status) ? <Link href={`/news/${encodeURIComponent(record.story.path)}`} className="link">View public article</Link> : null}
          </header>
          {access.canEdit && (["in-review", "published", "archived"].includes(record.story.status) || actions.canPublish) ? (
            <label className="form-control">Editor credit
              <select className="select select-bordered" disabled={working} value={editorIdentity} onChange={(event) => {
                editorRef.current = event.target.value
                setEditorIdentity(event.target.value)
              }}>
                {access.identities.map((identity) => <option key={`${identity.type}:${identity.id}`} value={`${identity.type}:${identity.id}`}>
                  {stripHtmlText(identity.name)} ({identity.type})
                </option>)}
              </select>
            </label>
          ) : null}
          {actions.canEdit ? (
            <>
              <form onSubmit={(event) => { event.preventDefault(); save("content") }} className="space-y-4">
                <fieldset disabled={working} className="space-y-4">
                  <legend className="text-xl font-semibold">Story text</legend>
                  <label className="form-control">Title<input required maxLength={1000} className="input input-bordered" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
                  <label className="form-control">Byline<input required maxLength={1000} className="input input-bordered" value={form.byline} onChange={(event) => setForm({ ...form, byline: event.target.value })} /></label>
                  <TiptapEditor key={id} value={form.body} onChange={(body) => setForm((current) => ({ ...current, body }))}
                    preset="full" fontScope="article" readOnly={working} minHeight={300} ariaLabel="News story body"
                    uploadContext={uploadContext} mediaLibrary={editorMedia} onRefreshMediaLibrary={refreshEditorMedia}
                    showImageUpload={!["published", "archived"].includes(record.story.status)} enableYoutube deleteImagesOnRemove={false} onBusyChange={updateMediaBusy} resizable />
                  <button className="btn btn-primary" disabled={working || !contentDirty}>Save text</button>
                </fieldset>
              </form>
              {!["published", "archived"].includes(record.story.status) ? <section className="card border border-base-300 bg-base-100"><fieldset disabled={working || contentDirty} className="card-body gap-4">
                <legend className="text-xl font-semibold">Story media</legend>
                {contentDirty ? <p role="status">Save story text before managing media.</p> : null}
                {["cover", "profile", "gallery"].map((kind) => (
                  <GalleryManager
                    key={`${id}:${kind}`}
                    entityType="news"
                    entityId={id}
                    entityLabel={stripHtmlText(record.story.title)}
                    currentUser={session?.user}
                    folderKind={kind}
                    title={kind === "gallery" ? "Story Gallery" : `${kind === "cover" ? "Cover" : "Profile"} Picture Uploader`}
                    basePrefix={`platformpics/news/${id}/${kind}/`}
                    lockedRootPrefix={`platformpics/news/${id}/${kind}/`}
                    singleImageMode={kind !== "gallery"}
                    allowVideo={kind === "gallery"}
                    mediaAdapter={mediaAdapter}
                    onDirtyChange={updateMediaDirty}
                    onBusyChange={updateMediaBusy}
                  />
                ))}
              </fieldset></section> : null}
            </>
          ) : <div className="prose max-w-none" dangerouslySetInnerHTML={{ __html: sanitizeDefaultHtml(record.body) }} />}
          <section className="space-y-3">
            <h2 className="text-xl font-semibold">Workflow</h2>
            {dirty ? <p role="status">Save text and media changes before changing the story status.</p> : null}
            <div className="flex flex-wrap gap-3">
              {[
                ["canSubmit", "in-review", "Submit for review"], ["canReturn", "draft", "Return to draft"],
                ["canPublish", "published", "Publish"], ["canArchive", "archived", "Archive"], ["canRemove", "removed", "Remove from news"],
              ].map(([action, nextStatus, label]) => actions[action] ? <button key={action} type="button" className="btn btn-outline" disabled={working || dirty} onClick={() => save("status", nextStatus)}>{label}</button> : null)}
            </div>
          </section>
          {["published", "archived"].includes(record.story.status)
            && (access.canEdit || access.canPublish || (access.canCreate && record.story.createdByUserID === access.userID)) ? (
            <ArticleAnnouncement key={id} entityType="News" entityId={id} disabled={working}>
              <NewsCard news={record.story} size="sm" showIdentityGlow={false} />
            </ArticleAnnouncement>
          ) : null}
        </>
      ) : null}
    </div>
  )
}
