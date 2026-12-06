import Link from "next/link"
import { useEffect, useState } from "react"
import { newsRequest } from "@/utils/news-workflow"

export function newsApplicationFormValues(application) {
  return {
    byline: application?.byline ?? "", proposedScope: application?.proposedScope ?? "",
    interests: application?.interests ?? "", writingSample: application?.writingSample ?? "",
    sampleUrl: application?.sampleUrl ?? "", termsAccepted: false,
  }
}

export default function NewsApplicationForm({ form, onChange, onSubmit, busy, feedback, submitLabel = "Submit application", unchanged = false }) {
  return (
    <form onSubmit={onSubmit} className="card bg-base-100"><fieldset disabled={busy} className="card-body gap-4">
      {feedback ? <p className="alert alert-warning">Review feedback: {feedback}</p> : null}
      <label className="form-control">News author byline
        <input required maxLength={300} className="input input-bordered" value={form.byline}
          onChange={(event) => onChange({ ...form, byline: event.target.value })} />
        <span className="text-sm text-base-content/70">Shown below your name on news user cards after approval.</span>
      </label>
      <label className="form-control">Proposed writing scope
        <textarea required maxLength={4000} className="textarea textarea-bordered" value={form.proposedScope}
          onChange={(event) => onChange({ ...form, proposedScope: event.target.value })} />
        <span className="text-sm text-base-content/70">Describe the topics, communities or areas you intend to cover.</span>
      </label>
      <label className="form-control">Writing interests
        <textarea required maxLength={4000} className="textarea textarea-bordered" value={form.interests}
          onChange={(event) => onChange({ ...form, interests: event.target.value })} />
      </label>
      <label className="form-control">Writing sample
        <textarea maxLength={10000} rows={8} className="textarea textarea-bordered" value={form.writingSample}
          onChange={(event) => onChange({ ...form, writingSample: event.target.value })} />
      </label>
      <label className="form-control">Or an HTTPS writing sample link
        <input type="url" pattern="https://.*" maxLength={2048} className="input input-bordered" value={form.sampleUrl}
          onChange={(event) => onChange({ ...form, sampleUrl: event.target.value })} />
      </label>
      <p>Provide an original sample or a link to work you are entitled to share. Authors must use accurate attribution,
        respect copyright and privacy, and follow the <Link href="/about/policies" className="link">guild policies</Link>.</p>
      <label className="flex items-center gap-3">
        <input type="checkbox" required className="checkbox" checked={form.termsAccepted}
          onChange={(event) => onChange({ ...form, termsAccepted: event.target.checked })} />
        I accept the author terms and editorial review process.
      </label>
      <button className="btn btn-primary" disabled={busy || !form.termsAccepted || unchanged}>{busy ? "Submitting..." : submitLabel}</button>
    </fieldset></form>
  )
}

export function NewsApplicationEditor({ userID, active }) {
  const [record, setRecord] = useState(null)
  const [form, setForm] = useState(newsApplicationFormValues())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [retry, setRetry] = useState(0)
  const loaded = record?.userID === userID
  const application = loaded ? record.application : null
  const original = newsApplicationFormValues(application)
  const dirty = Object.keys(original).some((field) => field !== "termsAccepted" && form[field] !== original[field])

  useEffect(() => {
    if (!active || loaded) return undefined
    let cancelled = false
    newsRequest("/applications/me").then((data) => {
      if (cancelled) return
      setRecord({ userID, application: data.application })
      setForm(newsApplicationFormValues(data.application))
      setError("")
    }).catch((failure) => {
      console.error("Failed to load own news application:", failure)
      if (!cancelled) setError(failure.message)
    })
    return () => { cancelled = true }
  }, [active, loaded, retry, userID])

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError("")
    setMessage("")
    try {
      const fields = { ...form, sampleUrl: form.sampleUrl.trim() || null }
      const updated = await newsRequest(application ? "/applications/me" : "/applications", {
        method: application ? "PUT" : "POST",
        body: JSON.stringify(application ? { revision: application.revision, application: fields } : fields),
      })
      setRecord({ userID, application: updated })
      setForm(newsApplicationFormValues(updated))
      setMessage(updated.approvedAt
        ? "Updates submitted for review. Your approved byline, scope and author access remain live until the updates are approved."
        : "Application submitted for review.")
    } catch (failure) {
      console.error("Failed to update own news application:", failure)
      setError(failure.message)
    } finally { setBusy(false) }
  }

  function reload() {
    if (dirty && !window.confirm("Discard unsaved application edits and reload?")) return
    setRecord(null)
    setError("")
    setMessage("")
    setRetry((value) => value + 1)
  }

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Edit author application</h2>
      {error ? <p role="alert" className="alert alert-error">{error}</p> : null}
      {message ? <p role="status" className="alert alert-success">{message}</p> : null}
      {!loaded && !error ? <p role="status">Loading your application...</p> : null}
      {error && !loaded ? <button type="button" className="btn btn-outline" onClick={reload}>Retry loading application</button> : null}
      {loaded ? (
        <>
          {application ? <p>Latest submission: <span className="badge badge-outline">{application.status}</span></p> : <p>You have not submitted an author application yet.</p>}
          {application?.approvedAt ? <div className="space-y-2 rounded-box border border-base-300 p-4">
            <p><strong>Current approved byline:</strong> {application.approvedByline}</p>
            <p className="whitespace-pre-wrap"><strong>Current approved scope:</strong> {application.approvedProposedScope}</p>
            <p>Changes below require editorial signoff. Your current approved values and author access stay live during review, including if an update is declined.</p>
          </div> : null}
          <NewsApplicationForm form={form} onChange={setForm} onSubmit={submit} busy={busy}
            feedback={application?.status === "declined" ? application.reviewNotes : null}
            submitLabel={application ? "Submit updates for review" : "Submit application"} unchanged={Boolean(application) && !dirty} />
          <button type="button" className="btn btn-outline" disabled={busy} onClick={reload}>{dirty ? "Discard edits and reload application" : "Reload application"}</button>
        </>
      ) : null}
    </section>
  )
}
