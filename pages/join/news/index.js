import Link from "next/link"
import { useState } from "react"
import { useSession } from "next-auth/react"
import JoinPageShell from "@/components/join/common/join-page-shell"
import NewsApplicationForm, { newsApplicationFormValues } from "@/components/join/news-application-form"
import { newsRequest } from "@/utils/news-workflow"

export default function JoinNews() {
  const { data: session, status } = useSession()
  const userID = session?.user?.id
  const [result, setResult] = useState(null)
  const application = result?.userID === userID ? result?.application : null
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [form, setForm] = useState(newsApplicationFormValues())

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError("")
    try {
      const data = await newsRequest("/applications", { method: "POST", body: JSON.stringify({
        ...form, sampleUrl: form.sampleUrl.trim() || null,
      }) })
      setResult({ userID, application: data })
    } catch (failure) {
      console.error("Failed to submit news author application:", failure)
      setError(failure.message)
    } finally { setBusy(false) }
  }

  async function refresh() {
    setBusy(true)
    setError("")
    try { setResult({ userID, application: (await newsRequest("/applications/me")).application }) }
    catch (failure) {
      console.error("Failed to refresh news author application:", failure)
      setError(failure.message)
    } finally { setBusy(false) }
  }

  const approved = application?.status === "approved" || Boolean(application?.approvedAt)
  return (
    <JoinPageShell title="Apply as a News Author" description="Apply once for your account. Approved authors may write as themselves or any linked artist."
      canonicalSlug="join/news" metadata={{ title: "News author application", robots: "noindex, nofollow" }}>
      {status === "loading" ? <p role="status">Checking sign-in...</p> : null}
      {status === "unauthenticated" ? <Link className="btn btn-primary" href="/api/auth/signin?callbackUrl=%2Fjoin%2Fnews">Sign in to apply</Link> : null}
      {error ? <p role="alert" className="alert alert-error">{error}</p> : null}
      {status === "authenticated" && !application ? <button type="button" className="btn btn-outline" disabled={busy} onClick={refresh}>Check existing application</button> : null}
      {status === "authenticated" && approved ? (
        <div className="card bg-base-100"><div className="card-body">
          <h2 className="card-title">You have news author access</h2>
          <p>You can manage multiple drafts and submit them for editorial review.</p>
          <Link href="/portal/news" className="btn btn-primary">Open editorial hub</Link>
        </div></div>
      ) : null}
      {status === "authenticated" && !approved && application?.status === "pending" ? (
        <div className="card bg-base-100"><div className="card-body">
          <h2 className="card-title">Application pending review</h2>
          <p>An editor or administrator will review your writing sample.</p>
          <button type="button" className="btn btn-outline" disabled={busy} onClick={refresh}>Refresh application status</button>
        </div></div>
      ) : null}
      {status === "authenticated" && !approved && application?.status !== "pending" ? (
        <NewsApplicationForm form={form} onChange={setForm} onSubmit={submit} busy={busy}
          feedback={application?.status === "declined" ? application.reviewNotes : null} />
      ) : null}
    </JoinPageShell>
  )
}
