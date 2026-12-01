// The confirmation email for a ticket order (story #425). Pure, so what is in the message can be tested. Every value that
// came from a person (event titles, names) is escaped before it goes into the HTML.
// A relative import, because the unit tests run in plain Node, which does not know the "@/" alias.
// eslint-disable-next-line import/no-relative-parent-imports
import { formatEventWhen } from '../utils/venue-page.js'

export const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character])

// `tickets` are normalized tickets plus the attachment's file name: { identifier, ticketType, eventTitle, venueName, startTime, fileName }.
export function buildTicketEmail({ name, orderNumber, tickets, siteUrl }) {
  const list = Array.isArray(tickets) ? tickets : []
  const base = String(siteUrl || '').replace(/\/+$/, '')
  const link = `${base}/tickets`
  const first = list[0]
  const subject = first
    ? list.length > 1 && list.some((ticket) => ticket.eventTitle !== first.eventTitle)
      ? `Your ${list.length} tickets are confirmed`
      : `Your ${list.length === 1 ? 'ticket' : `${list.length} tickets`} for ${first.eventTitle || 'your event'}`
    : 'Your tickets are confirmed'
  const hello = name ? `Hi ${name},` : 'Hi,'

  const lines = list.map((ticket) => {
    const when = formatEventWhen(ticket.startTime) || 'Date to be announced'
    return { title: ticket.eventTitle || 'Event', detail: [ticket.ticketType, when, ticket.venueName].filter(Boolean).join(' · '), identifier: ticket.identifier, file: ticket.fileName }
  })

  const text = [
    hello,
    '',
    `You're in! ${list.length} ticket${list.length === 1 ? '' : 's'} confirmed${orderNumber ? ` (order ${orderNumber})` : ''}.`,
    '',
    ...lines.flatMap((line) => [`${line.title}`, `  ${line.detail}`, `  Ticket: ${line.identifier}`, line.file ? `  QR code: attached as ${line.file}` : '', '']),
    `You can also see your tickets and QR codes any time at ${link}`,
    'Show the QR code at the door. Each ticket can be used once.',
  ].filter((line, index, all) => line !== '' || all[index - 1] !== '').join('\n')

  const html =
    '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#222">' +
    `<h2 style="margin:0 0 12px">You're in!</h2><p>${escapeHtml(hello)}</p>` +
    `<p>${list.length} ticket${list.length === 1 ? '' : 's'} confirmed${orderNumber ? ` (order ${escapeHtml(orderNumber)})` : ''}. Your QR codes are attached.</p>` +
    lines.map((line) => `<div style="border:1px solid #ddd;border-radius:8px;padding:12px;margin:12px 0"><strong>${escapeHtml(line.title)}</strong><br>${escapeHtml(line.detail)}<br><code style="font-size:11px;word-break:break-all">${escapeHtml(line.identifier)}</code></div>`).join('') +
    `<p><a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 20px;background:#111;color:#fff;text-decoration:none;border-radius:6px">See my tickets</a></p>` +
    '<p style="font-size:12px;color:#666">Show the QR code at the door. Each ticket can be used once.</p></div>'

  return { subject, text, html }
}
