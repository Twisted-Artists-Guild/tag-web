/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source - low-profit - human-first*/

import { useState } from "react"
import DynaFormDB from "@/components/widgets/DynaFormDB"
import BlogCard from "@/components/cards/card_blog"
import ArticleAnnouncement from "@/components/feed/article-announcement"

export default function BlogPublicationForm(props) {
  const original = props.formData
  const [status, setStatus] = useState(original?.statusID ?? 0)
  function prepareSubmission(values) {
    return {
      ...values,
      blogID: original?.blogID || 0,
      modified: original?.modified ?? null,
      statusID: Number(status),
    }
  }

  return (
    <div className="space-y-6">
    <DynaFormDB {...props} prepareSubmission={prepareSubmission}
      renderBeforeSubmit={(values, submitting) => (
        <div className="space-y-4">
          <label className="form-control">Publication status
            <select className="select select-bordered" value={status} disabled={submitting}
              onChange={(event) => setStatus(Number(event.target.value))}>
              <option value={0}>Draft</option>
              <option value={1}>Pending review</option>
              <option value={2}>Published</option>
              {original ? <option value={3}>Archived / retracted</option> : null}
            </select>
          </label>
        </div>
      )} />
      {original?.statusID === 2 ? (
        <ArticleAnnouncement entityType="Blog" entityId={original.blogID}>
          <BlogCard blog={original} size="sm" showIdentityGlow={false}
            showImpressions={false} showComments={false} showReport={false} />
        </ArticleAnnouncement>
      ) : null}
    </div>
  )
}
