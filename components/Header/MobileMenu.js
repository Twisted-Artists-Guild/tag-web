/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/
"use client"

import { useEffect, useRef } from "react"
import Link from "next/link"
import { useRouter } from "next/router"
import { NAV_LINKS } from "@/components/Header/nav-links"

/**
 * Mobile menu under the header (below 1060px).
 * @param {{ id: string, open: boolean, onClose: () => void, activeHref?: string, triggerRef?: { current: HTMLButtonElement | null } }} props
 */
export default function MobileMenu({ id, open, onClose, activeHref, triggerRef }) {
  const router = useRouter()
  const menuRef = useRef(null)

  // Close on navigation and on Escape
  useEffect(() => {
    if (!open) return undefined

    menuRef.current?.querySelector("a[href]")?.focus()

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        event.preventDefault()
        onClose()
        triggerRef?.current?.focus()
      }
    }

    router.events.on("routeChangeStart", onClose)
    document.addEventListener("keydown", handleKeyDown, true)
    return () => {
      router.events.off("routeChangeStart", onClose)
      document.removeEventListener("keydown", handleKeyDown, true)
    }
  }, [open, onClose, router.events, triggerRef])

  return (
    <nav ref={menuRef} id={id} aria-label="Main page navigation" className={`tag-mobile-menu${open ? " is-open" : ""}`} hidden={!open}>
      <ul className="tag-mobile-menu__links">
        {NAV_LINKS.map((link, index) => (
          <li key={link.href} style={{ "--i": index }}>
            <Link href={link.href} onClick={onClose} aria-current={link.href === activeHref ? "page" : undefined}>
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
