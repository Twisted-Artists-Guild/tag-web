/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source - low-profit - human-first*/

import UnifiedCard from "@/components/cards/UnifiedCard"
import { stripHtmlText } from "@/components/security/sanitize"
import { useEntityProfileImage } from "@/hooks/useEntityProfileImage"

export function NewsCredit({ credit, label, showIdentityGlow = true }) {
  const profileImage = useEntityProfileImage(credit?.type, credit?.id)
  if (!credit) return null
  const byline = credit.type === "user" ? stripHtmlText(credit.byline || "") : ""

  return (
    <section aria-label={label}>
      <UnifiedCard
        title={stripHtmlText(credit.name)}
        summary={byline || label}
        footer={byline ? <p className="text-xs text-base-content/70">{label}</p> : null}
        href={credit.href}
        badge={credit.type === "artist" ? "Artist" : "User"}
        profileImage={profileImage || credit.imageUrl}
        profileImageAlt={`${stripHtmlText(credit.name)} profile picture`}
        size="xs"
        orientation="horizontal"
        compact
        showIdentityGlow={showIdentityGlow}
        showAuthor={false}
        showImpressions={false}
        showComments={false}
        showReport={false}
      />
    </section>
  )
}

export default function NewsCard({
  news,
  size = "md",
  orientation = "vertical",
  showIdentityGlow = true,
}) {
  return (
    <UnifiedCard
      title={stripHtmlText(news.title)}
      summary={news.byline}
      image={news.coverPic?.url}
      imageAlt={news.coverPic?.altText || stripHtmlText(news.title)}
      profileImage={news.profilePic?.url}
      profileImageAlt={news.profilePic?.altText || `${stripHtmlText(news.title)} profile picture`}
      href={`/news/${encodeURIComponent(news.path)}`}
      badge={news.status === "archived" ? "Archived news" : "News"}
      date={news.publishedAt}
      size={size}
      orientation={orientation}
      showIdentityGlow={showIdentityGlow}
      showAuthor={false}
      showImpressions={false}
      showComments={false}
      showReport={false}
      footer={(
        <div className="mt-auto space-y-2">
          <NewsCredit credit={news.author} label="Written by" showIdentityGlow={showIdentityGlow} />
          <NewsCredit credit={news.editor} label="Edited by" showIdentityGlow={showIdentityGlow} />
        </div>
      )}
    />
  )
}
