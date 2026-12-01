/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/

import { fetchEventImage, renderTicketQr } from "@/libs/ticket-qr"
import serverFetch from "@/libs/serverFetch"
import { normalizeMyTicket } from "@/utils/my-tickets"
import { getSessionTokenFromRequest } from "@/utils/venue-form"

// The QR code image of one of the signed-in user's own tickets. The API checks the ticket belongs to them and signs the code;
// this route only draws it. Nothing is stored, and the browser may keep it privately for a few minutes.
export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET")
    return res.status(405).json({ error: "Method not allowed" })
  }

  const id = Number(req.query.id)
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: "Invalid ticket" })

  const token = getSessionTokenFromRequest(req)
  if (!token) return res.status(401).json({ error: "Sign in to see your tickets" })

  let apiResponse
  try {
    apiResponse = await serverFetch(`/tickets/mine/${id}`, { headers: { Authorization: `Bearer ${token}` } })
  } catch {
    return res.status(502).json({ error: "Tickets are not available right now" })
  }

  if (apiResponse.status === 401) return res.status(401).json({ error: "Sign in to see your tickets" })
  if (apiResponse.status === 404) return res.status(404).json({ error: "Ticket not found" })
  if (!apiResponse.ok) return res.status(502).json({ error: "Tickets are not available right now" })

  const ticket = normalizeMyTicket(await apiResponse.json())
  if (!ticket.qrPayload) return res.status(404).json({ error: "This ticket has no QR code" })

  try {
    const png = await renderTicketQr({ payload: ticket.qrPayload, eventImage: await fetchEventImage(ticket.imageUrl) })
    res.setHeader("Content-Type", "image/png")
    res.setHeader("Cache-Control", "private, max-age=300")
    return res.status(200).send(png)
  } catch (error) {
    console.error("Ticket QR rendering failed:", error?.message)
    return res.status(500).json({ error: "Could not draw the QR code" })
  }
}
