import Link from "next/link"
import dynamic from "next/dynamic"
import { useRouter } from "next/router"
import { useEffect, useState } from "react"
import TagSEO from "@/components/TagSEO"
import { NewsCredit } from "@/components/cards/card_news"
import useNewsAccess from "@/hooks/use-news-access"
import { canReviewNewsApplication, newsIdentity, newsRequest } from "@/utils/news-workflow"
import { stripHtmlText } from "@/components/security/sanitize"

const TiptapEditor = dynamic(() => import("@/components/tiptap/tiptap-editor"), { ssr: false })
const NewsApplicationEditor = dynamic(() => import("@/components/join/news-application-form").then((module) => module.NewsApplicationEditor), { ssr: false })

export default function NewsHub() {
  const router = useRouter()
  const { status, access, loading, error: accessError } = useNewsAccess()
  const [mode, setMode] = useState("create")
  const [publicationStatus, setPublicationStatus] = useState("published")
  const [submissionStatus, setSubmissionStatus] = useState("in-review")
  const [list, setList] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [notes, setNotes] = useState({})
  const [draft, setDraft] = useState({ path: "", title: "", byline: "", author: "", body: "<p></p>" })
  const menus = [
    { label: "Authors", tabs: access?.canCreate ? [
      { key: "create", label: "Create Story Draft" }, { key: "mine", label: "My drafts" },
      { key: "submissions", label: "My submissions" }, { key: "my-application", label: "Edit author application" },
    ] : [] },
    { label: "Editors", tabs: [
      ...(access?.canEdit ? [{ key: "review", label: "Review queue" }] : []),
      ...(access?.canEdit || access?.canPublish ? [{ key: "published", label: "Published / archived" }] : []),
      ...(access?.canReviewApplications ? [{ key: "applications", label: "Author applications" }] : []),
    ] },
  ]
  const tabs = menus.flatMap((menu) => menu.tabs)
  const view = tabs.some((tab) => tab.key === mode) ? mode : tabs[0]?.key
  const endpoint = !view || ["create", "my-application"].includes(view) ? null : view === "applications" ? "/applications?pageSize=20"
    : `/workspace?pageSize=20&status=${view === "mine" ? "draft" : view === "review" ? "in-review" : view === "submissions" ? submissionStatus : publicationStatus}${["mine", "submissions"].includes(view) ? "&mine=true" : ""}`
  const listKey = `${access?.userID}:${endpoint}`
  const currentList = endpoint && list?.key === listKey ? list : null
  const items = currentList?.items || []
  const nextCursor = currentList?.nextCursor
  const listLoading = access && endpoint && !currentList
  const listError = currentList?.error

  useEffect(() => {
    if (!access || !endpoint) return undefined
    let cancelled = false
    newsRequest(endpoint).then((data) => {
      if (!cancelled) setList({ ...data, key: listKey, error: "" })
    }).catch((failure) => {
      console.error("Failed to load news workspace:", failure)
      if (!cancelled) setList({ items: [], nextCursor: null, key: listKey, error: failure.message })
    })
    return () => { cancelled = true }
  }, [access, view, endpoint, listKey])

  async function loadMore() {
    setBusy(true)
    setError("")
    try {
      const data = await newsRequest(`${endpoint}&cursor=${nextCursor}`)
      setList((current) => ({ ...current, items: [...current.items, ...data.items], nextCursor: data.nextCursor }))
    } catch (failure) {
      console.error("Failed to load more news workspace entries:", failure)
      setError(failure.message)
    } finally { setBusy(false) }
  }

  async function createDraft(event) {
    event.preventDefault()
    setBusy(true)
    setError("")
    try {
      const author = newsIdentity(draft.author || `user:${access.userID}`)
      const data = await newsRequest("", {
        method: "POST", body: JSON.stringify({ ...draft, author }),
      })
      await router.push(`/portal/news/${data.story.newsStoryID}`)
    } catch (failure) {
      console.error("Failed to create news draft:", failure)
      setError(failure.message)
    } finally { setBusy(false) }
  }

  async function review(application, decision) {
    setBusy(true)
    setError("")
    try {
      await newsRequest(`/applications/${application.userID}`, { method: "PATCH", body: JSON.stringify({
        status: decision, revision: application.revision, notes: notes[application.userID] || null,
      }) })
      setList((current) => ({ ...current, items: current.items.filter((item) => item.userID !== application.userID) }))
    } catch (failure) {
      console.error("Failed to review news author application:", failure)
      setError(failure.message)
    } finally { setBusy(false) }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <TagSEO metadataProp={{ title: "News editorial hub", robots: "noindex, nofollow" }} canonicalSlug="portal/news" />
      <h1 className="text-3xl font-bold text-primary">News editorial hub</h1>
      <p>Work on multiple drafts, submit stories for review, and manage editorial decisions.</p>
      {loading ? <p role="status">Loading news access...</p> : null}
      {status === "unauthenticated" ? <Link href="/api/auth/signin?callbackUrl=%2Fportal%2Fnews" className="btn btn-primary">Sign in to continue</Link> : null}
      {accessError || error || listError ? <p role="alert" className="alert alert-error">{accessError || error || listError}</p> : null}
      <div className="grid items-start gap-6 md:grid-cols-2">
        {menus.filter((menu) => menu.tabs.length > 0).map((menu) => (
          <nav key={menu.label} aria-label={menu.label} className="space-y-2">
            <h2 className="text-lg font-semibold">{menu.label}</h2>
            <div className="flex flex-wrap gap-2">
              {menu.tabs.map((tab) => <button key={tab.key} type="button" className={`btn btn-sm ${view === tab.key ? "btn-primary" : "btn-outline"}`}
                aria-pressed={view === tab.key} disabled={busy} onClick={() => { setMode(tab.key); setError("") }}>{tab.label}</button>)}
            </div>
          </nav>
        ))}
      </div>
      {access?.canCreate ? <div hidden={view !== "my-application"}>
        <NewsApplicationEditor key={access.userID} userID={access.userID} active={view === "my-application"} />
      </div> : null}
      {view === "create" && access?.canCreate ? (
        <form onSubmit={createDraft} className="card border border-base-300 bg-base-100"><fieldset disabled={busy} className="card-body gap-3">
          <legend className="text-xl font-semibold">Create Story Draft</legend>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="form-control">Title<input required maxLength={1000} className="input input-bordered"
              value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
            <div className="form-control">
              <label htmlFor="news-draft-path">URL path (slug)</label>
              <input id="news-draft-path" required maxLength={160} pattern="[a-z0-9](?:[a-z0-9\-]*[a-z0-9])?" className="input input-bordered"
                aria-describedby="news-draft-slug-help news-draft-slug-reservation"
                value={draft.path} onChange={(event) => setDraft({ ...draft, path: event.target.value })} />
              <p id="news-draft-slug-help" className="text-sm text-base-content/70">A slug is the URL-friendly name for your story, such as <code>community-arts-update</code>. Use lowercase letters, numbers, and hyphens.</p>
              <p id="news-draft-slug-reservation" className="text-sm text-base-content/70">We plan to add a slug reservation workflow once we decide the public URL format.</p>
            </div>
            <label className="form-control">Byline<input required maxLength={1000} className="input input-bordered"
              value={draft.byline} onChange={(event) => setDraft({ ...draft, byline: event.target.value })} /></label>
            <label className="form-control">Write as<select className="select select-bordered" value={draft.author || `user:${access.userID}`}
              onChange={(event) => setDraft({ ...draft, author: event.target.value })}>
              {access.identities.map((identity) => <option key={`${identity.type}:${identity.id}`} value={`${identity.type}:${identity.id}`}>
                {stripHtmlText(identity.name)} ({identity.type})
              </option>)}
            </select></label>
          </div>
          <div className="space-y-2">
            <h2 className="font-semibold">Story body</h2>
            <TiptapEditor value={draft.body} onChange={(body) => setDraft((current) => ({ ...current, body }))}
              preset="full" fontScope="article" placeholder="Start writing your story..." minHeight={300}
              ariaLabel="Draft story body" readOnly={busy} allowImageUploads={false} deleteImagesOnRemove={false} enableYoutube resizable />
            <p className="text-sm text-base-content/70">Create the draft to upload pictures and manage its gallery.</p>
          </div>
          <button className="btn btn-primary self-start" disabled={busy}>Create draft</button>
        </fieldset></form>
      ) : null}
      {view === "published" ? <label className="form-control max-w-xs">Publication status
        <select className="select select-bordered" value={publicationStatus} disabled={busy}
          onChange={(event) => setPublicationStatus(event.target.value)}>
          <option value="published">Published</option><option value="archived">Archived</option><option value="removed">Removed</option>
        </select>
      </label> : null}
      {view === "submissions" ? <label className="form-control max-w-xs">Submission status
        <select className="select select-bordered" value={submissionStatus} disabled={busy}
          onChange={(event) => { setSubmissionStatus(event.target.value); setError("") }}>
          <option value="in-review">In review</option><option value="published">Published</option><option value="archived">Archived</option><option value="removed">Removed</option>
        </select>
      </label> : null}
      {listLoading ? <p role="status">Loading workspace...</p> : null}
      {endpoint && !listLoading && !error && !listError && items.length === 0 ? <p>No entries in this view.</p> : null}
      {!listLoading && endpoint ? (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => view === "applications" ? (
            <article key={item.userID} className="card border border-base-300 bg-base-100"><div className="card-body">
              <h2 className="card-title">{item.applicantName}</h2>
              {item.approvedAt ? <div className="rounded-box border border-base-300 p-3">
                <p><strong>Current approved byline:</strong> {item.approvedByline}</p>
                <p className="whitespace-pre-wrap"><strong>Current approved scope:</strong> {item.approvedProposedScope}</p>
              </div> : null}
              <p><strong>Requested byline:</strong> {item.byline}</p>
              <p className="whitespace-pre-wrap"><strong>Requested scope:</strong> {item.proposedScope}</p>
              <p className="whitespace-pre-wrap">{item.interests}</p>
              <p className="whitespace-pre-wrap">{item.writingSample}</p>
              {item.sampleUrl ? <a href={item.sampleUrl} target="_blank" rel="noopener noreferrer" className="link">Writing sample</a> : null}
              <label className="form-control">Review notes<textarea maxLength={4000} className="textarea textarea-bordered" value={notes[item.userID] || ""}
                disabled={busy} onChange={(event) => setNotes({ ...notes, [item.userID]: event.target.value })} /></label>
              <div className="flex gap-2">
                <button type="button" className="btn btn-primary" disabled={busy || !canReviewNewsApplication(item, access)} onClick={() => review(item, "approved")}>Approve author</button>
                <button type="button" className="btn btn-outline" disabled={busy || !canReviewNewsApplication(item, access) || !notes[item.userID]?.trim()} onClick={() => review(item, "declined")}>Decline</button>
              </div>
            </div></article>
          ) : (
            <article key={item.newsStoryID} className="card border border-base-300 bg-base-100"><div className="card-body">
              <h2 className="card-title"><Link href={`/portal/news/${item.newsStoryID}`} className="link">{stripHtmlText(item.title)}</Link></h2>
              <span className="badge badge-outline">{item.status}</span>
              <p>{stripHtmlText(item.byline)}</p>
              <NewsCredit credit={item.author} label="Written by" />
              <NewsCredit credit={item.editor} label="Edited by" />
              <Link href={`/portal/news/${item.newsStoryID}`} className="btn btn-outline">Open story</Link>
            </div></article>
          ))}
        </div>
      ) : null}
      {nextCursor && !listLoading ? <button type="button" className="btn btn-outline" disabled={busy} onClick={loadMore}>Load more</button> : null}
    </div>
  )
}
