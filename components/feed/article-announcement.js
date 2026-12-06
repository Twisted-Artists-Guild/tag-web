/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source - low-profit - human-first*/

import { useId, useState } from "react"

export default function ArticleAnnouncement({ entityType, entityId, disabled = false, children }) {
  const messageId = useId()
  const [body, setBody] = useState("")
  const [posting, setPosting] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")

  async function postToFeed(event) {
    event.preventDefault()
    if (posting || disabled) return
    setError("")
    setMessage("")
    if (!body.trim()) {
      setError("Enter a Post Body before posting.")
      return
    }
    setPosting(true)
    try {
      const response = await fetch("/api/Feed/articles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entityType, entityID: entityId, body: body.trim() }),
      })
      if (!response.ok) {
        const detail = response.headers.get("content-type")?.includes("json") ? await response.json() : null
        const validation = detail?.errors ? Object.values(detail.errors).flat().join(" ") : ""
        throw new Error(validation || detail?.title || `Unable to post to the feed (${response.status}).`)
      }
      setBody("")
      setMessage("Posted to your feed.")
    } catch (failure) {
      console.error("Failed to share article:", failure)
      setError(failure.message)
    } finally { setPosting(false) }
  }

  return (
    <form onSubmit={postToFeed} aria-label="Share article to feed">
      <fieldset disabled={disabled || posting} className="space-y-3 rounded-box border border-base-300 p-4">
        <legend className="font-semibold">Would you like to post about this revision on the social feed?</legend>
        <p className="text-sm text-base-content/70">Shares the saved article. Unsaved article edits are not included.</p>
        <label htmlFor={messageId} className="block font-medium">Post Body</label>
        <textarea id={messageId} required maxLength={5000} rows={3}
          className="textarea textarea-bordered w-full" value={body}
          placeholder="Tell readers about the article or what changed."
          onChange={(event) => setBody(event.target.value)} />
        {children ? <div className="max-w-xl">{children}</div> : null}
        {error ? <p role="alert" className="text-error">{error}</p> : null}
        {message ? <p role="status" className="text-success">{message}</p> : null}
        <button type="submit" className="btn btn-primary" disabled={disabled || posting || !body.trim()}>
          {posting ? "Posting..." : "Post to Feed"}
        </button>
      </fieldset>
    </form>
  )
}
