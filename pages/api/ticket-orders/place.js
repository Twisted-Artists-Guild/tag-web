/* This file is part of the Twisted Artists Guild project.

 Copyright (C) 2025 Twisted Artists Guild

 Licensed under the GNU General Public License v3.0
 (https://www.gnu.org/licenses/gpl-3.0.en.html).

 This software comes with NO WARRANTY; see the license for details.

 Open source · low-profit · human-first*/

import { getServerSession } from "next-auth/next"
import config from "@/config"
import { sendEmail } from "@/libs/azure-email"
import serverFetch from "@/libs/serverFetch"
import { buildTicketEmail } from "@/libs/ticket-email"
import { fetchEventImage, renderTicketQr } from "@/libs/ticket-qr"
import { authOptions } from "@/pages/api/auth/[...nextauth]"
import { normalizeMyTicket, normalizeMyTickets } from "@/utils/my-tickets"
import { isPaymentIntentId } from "@/utils/event-tickets"
import { ticketFileName } from "@/utils/ticket-qr"
import { getSessionTokenFromRequest } from "@/utils/venue-form"

// Azure's email limit on attachments (see libs/azure-email.js). Any further tickets are still in My Tickets.
const MAX_EMAILED = 20

async function emailTickets({ token, session, order }) {
  const to = String(session?.user?.email || "").trim()
  if (!to) return false

  const headers = { Authorization: `Bearer ${token}` }
  const list = await serverFetch(`/tickets/mine?orderId=${Number(order.orderId)}`, { headers })
  if (!list.ok) return false
  const summaries = normalizeMyTickets(await list.json()).tickets.slice(0, MAX_EMAILED)

  const tickets = []
  const attachments = []
  for (const [index, summary] of summaries.entries()) {
    const detail = await serverFetch(`/tickets/mine/${summary.id}`, { headers })
    if (!detail.ok) continue
    const ticket = normalizeMyTicket(await detail.json())
    if (!ticket.qrPayload) continue
    const png = await renderTicketQr({ payload: ticket.qrPayload, eventImage: await fetchEventImage(ticket.imageUrl) })
    const fileName = ticketFileName(index + 1, ticket.ticketType)
    attachments.push({ name: fileName, contentType: "image/png", contentInBase64: png.toString("base64") })
    tickets.push({ ...ticket, fileName })
  }

  // Without a signing key there are no QR codes to send; the tickets are still in My Tickets.
  if (tickets.length === 0) return false

  const mail = buildTicketEmail({ name: session?.user?.name, orderNumber: order.orderNumber, tickets, siteUrl: `https://${config.domainName}` })
  await sendEmail(to, mail.subject, mail.text, mail.html, undefined, attachments)
  return true
}

// Places the signed-in buyer's ticket order and emails the tickets. The buyer and the email address both come from the session,
// never from the request, so tickets can only be sent to the person who is signed in. A failed email never fails the order.
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST")
    return res.status(405).json({ message: "Method not allowed" })
  }

  const session = await getServerSession(req, res, authOptions)
  const token = getSessionTokenFromRequest(req)
  if (!session?.user || !token) return res.status(401).json({ message: "Sign in to get tickets." })

  let requestBody = {}
  try { requestBody = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {} } catch { /* treated as no payment */ }
  const paymentIntentId = isPaymentIntentId(requestBody?.paymentIntentId) ? String(requestBody.paymentIntentId).trim() : ""

  let placed
  try {
    placed = await serverFetch("/order/place-order", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ paymentIntentId }),
    })
  } catch {
    return res.status(502).json({ message: "Could not get your tickets. Try again." })
  }

  const body = await placed.text().catch(() => "")
  if (!placed.ok) {
    let message = ""
    try { message = JSON.parse(body)?.message } catch { /* not JSON */ }
    return res.status(placed.status).json({ message: message || "Could not get your tickets." })
  }

  let data
  try { data = JSON.parse(body) } catch { data = {} }
  const order = {
    orderId: data.orderId ?? data.OrderId,
    orderNumber: data.orderNumber ?? data.OrderNumber ?? "",
    ticketCount: data.ticketCount ?? data.TicketCount ?? 0,
  }

  let emailed = false
  try {
    emailed = order.orderId ? await emailTickets({ token, session, order }) : false
  } catch (error) {
    console.error("Ticket confirmation email failed:", error?.message)
  }

  return res.status(200).json({ ...order, emailed })
}
