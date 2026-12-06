/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/
"use client"

import Link from "next/link"
import Image from "next/image"
import { X } from 'lucide-react' // Import X icon

export default function NotificationsDropdown({ notifications = [], onClose, activeContextColor = "#3B82F6", onNotificationClick }) {
  const subPanelTintStyle = {
    borderColor: `${activeContextColor}70`,
    backgroundColor: `${activeContextColor}1A`,
    backgroundImage: `linear-gradient(180deg, ${activeContextColor}24 0%, ${activeContextColor}14 100%)`,
    boxShadow: `inset 0 0 0 1px ${activeContextColor}2E`,
  }

  return (
    <div className="h-full w-full flex flex-col max-h-[80vh] overflow-hidden shadow-lg border border-base-300 bg-base-100">
      {/* Header */}
      <div
        className="flex items-center justify-between p-4 border-b border-base-200 bg-base-200 text-base-content"
        style={{ ...subPanelTintStyle, boxShadow: `inset 0 -2px 0 ${activeContextColor}66, inset 0 0 0 1px ${activeContextColor}2E` }}
      >
        <h3 className="text-xl font-bold">Notifications</h3>
        <button type="button" aria-label="Close notifications" onClick={onClose} className="btn btn-ghost btn-sm btn-circle">
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      {/* Content Area */}
      <div className="flex-1 overflow-y-auto" style={{ backgroundColor: `${activeContextColor}10` }}>
        {notifications.length === 0 ? (
          <div className="text-sm text-base-content/70 text-center py-4">No new notifications.</div>
        ) : (
          <div className="divide-y divide-base-200 rounded-box border m-2" style={subPanelTintStyle}>
            {notifications.map((n, i) => (
              <Link
                key={i}
                href={n.href || "/"}
                className="flex items-center gap-3 p-3 rounded-lg cursor-pointer hover:bg-base-200 transition-colors border border-transparent"
                style={{ borderLeftColor: activeContextColor, borderLeftWidth: "3px", backgroundColor: i % 2 === 0 ? `${activeContextColor}14` : `${activeContextColor}0C` }}
                onClick={(event) => {
                  onNotificationClick?.(n, event)
                  if (!event.defaultPrevented) {
                    onClose?.()
                  }
                }}
              >
                <div className="avatar">
                  <div className="w-10 rounded-full" style={{ boxShadow: `0 0 0 2px ${activeContextColor}66` }}>
                    <Image src={n.avatar || "/placeholder.svg?height=40&width=40"} alt="avatar" width={40} height={40} />
                  </div>
                </div>
                <div className="flex-1">
                  <div className="font-semibold text-base-content">
                    {n.pinned ? <span className="badge badge-primary badge-sm mr-2" title="Stays here until the event is over">Pinned</span> : null}
                    {n.title}
                  </div>
                  <div className="text-sm text-base-content/70 truncate">{n.body}</div>
                </div>
                <div className="text-xs text-base-content/50 whitespace-nowrap">{n.time}</div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
