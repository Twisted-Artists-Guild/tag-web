# Events, ticketing and check-in

The Guild's events feature (GitHub issue #411, stories #420 to #440). It lets artists and venues publish one-time and recurring events,
sell or give away tickets, deliver signed QR tickets, check people in at the door, remind attendees, and report on attendance and revenue.

API details live in the `tag-api` repo: `docs/venue-events-api.md` (endpoints, roles, rules, database scripts, settings). Venue pages are
described in [venues.md](./venues.md). This page covers what the website does and how to test it.

## What it does

| Area | What people can do |
| --- | --- |
| **Hosting and roles** | An event belongs to an artist or to a venue. Its owner can add people with a role: Owner, Admin, Staff, Check-in or Read-only. Staff (Moderators) can manage any event |
| **Create and edit** | Venue owners create events in the venue portal. Publishing lists what is still missing. Events can be unpublished or cancelled |
| **Recurring events** | A weekly (or other) schedule generates dates. Single dates can be changed or cancelled without touching the rest |
| **Ticket types** | Several tiers per event: price, quantity or percentage of capacity, sales window, per-order limit, public or hidden. Capacity can never be exceeded |
| **Discovery** | `/events` list with filters, `/events/calendar` month view, an Events section on artist profiles, venue pages, and search results |
| **Buying** | Choose a date and quantity, add to the cart, hold the tickets for 15 minutes, then get them (free) or pay by card (paid) |
| **Paid checkout** | The server prices the cart and verifies the Stripe payment before issuing tickets; refunds go back through Stripe |
| **Tickets** | Each ticket has a unique identifier and a signed QR code (with the Guild logo and event picture). Delivered by email and in My tickets |
| **Check-in** | People with the Check-in role (or above) scan QR codes at the door. A ticket admits once, only inside the check-in window |
| **Notifications** | Ticket confirmation, event changes and cancellations, and reminders 24 hours, 2 hours and 30 minutes before (pinned until the event is over) |
| **Organizer analytics** | Capacity, sold, remaining, checked in, attendance and no-show rates, revenue by ticket type, sales over time, check-ins by hour, repeat attendees |
| **Staff report** | Platform totals, fees, top events and a check that tickets agree with the ledger, with a retry for failed ledger postings |

## Pages

| Page | Who |
| --- | --- |
| `/events` | Anyone. Upcoming events with search, category, price, city, state and date filters (kept in the URL) |
| `/events/calendar` | Anyone. Month calendar, `?month=YYYY-MM` |
| `/events/<path>` | Anyone. Event details, ticket types, date and quantity chooser (sign in to buy) |
| `/artists/<slug>` | Anyone. Includes the artist's upcoming events |
| `/venue/<slug>` | Anyone. Includes the venue's upcoming events |
| `/checkout/tickets` | Signed in. Review, hold, pay (paid) and get tickets |
| `/tickets`, `/tickets/<id>` | Signed in. My tickets and one large ticket for the door |
| `/notifications` (and the header bell) | Signed in. Event notifications |
| `/portal/venue/<slug>` and `.../events/new`, `.../events/<id>` | Venue owners, staff. Manage events; panels for Tickets, Schedule, Hosts and roles, Attendance and sales |
| `/portal/artist/<slug>/events`, `.../events/new`, `.../events/<id>` | The artist's users, staff (#479). Create events the artist hosts at any public venue (a venue picker on a new event), then the same form and panels as venue events. Linked from the artist portal nav as "Events" |
| `/check-in/<eventId>` | Check-in role and above. The scanner |
| `/portal/staff/events` | Staff only. The platform event report |

## Settings

Website: `STRIPE_PUBLIC_KEY`, `STRIPE_SECRET_KEY`, the Azure Communication Services pair for ticket emails, and optionally `TICKET_IMAGE_HOSTS`
(see [env.md](./env.md)). API: `TicketQr` signing key, `Stripe:SecretKey`, `Stripe:WebhookSecret`; run the SQL scripts `332`, `420` to `427`
and `440` first (see the API doc). Add the Stripe webhook `https://<api-host>/api/webhooks/stripe/tickets` for `payment_intent.succeeded`.

## Test data

Two optional scripts in the API repo's `sql_scripts/` (local or test databases only, never production), each with a `_remove` twin:
`424_sample_events.sql` (six upcoming events: free, weekly, paid tiers, not yet on sale, draft, cancelled) and `441_sample_event_activity.sql`
(sold tickets, check-ins and more). What `441` gives you to try on the UI:

| Event (`sample-activity-...`) | Try this |
| --- | --- |
| `past-concert` | Owner/staff: the Attendance and sales panel (8 tickets, 5 checked in, 2 no-shows, 1 refunded, paid revenue and fees, 1 repeat attendee). Staff: `/portal/staff/events` shows a ledger-failure warning with Try again |
| `past-workshop` | Free past event: attendance and no-show rates |
| `starting-soon` | Starts 25 minutes after you ran the script. Sign in as user 2 (staff, MANISH): My tickets shows 2 tickets with QR codes; the 30 minute reminder appears in the bell within a minute (API running). User 3 (Check-in role) can open `/check-in/<eventId>` and scan; user 1 (Read-only) can view but gets "Only event admins can see the numbers." |
| `tomorrow-show` | User 2 has a ticket; the 24 hour reminder appears |
| `sold-out-show` | Capacity 3, all sold: the page shows Sold out |
| `paid-upcoming` | No tickets sold: buy General ($15) and VIP ($40) with Stripe test cards |
| `artist-show`, `cirque-night` | Artist-owned: open `/artists/ArtByEm` and `/artists/QC_Cirque` and see them under Upcoming Events. User 2 manages Art by Em, user 3 manages Queen City Cirque (sign in as them to edit as an artist owner) |

Buyers are existing users 1 to 6; users 1, 2 and 3 can sign in locally. Sample paid orders use made-up payment ids, so refunding them through
Stripe fails; to test a refund make a real test-mode purchase on `paid-upcoming` first.

## Testing on the website

You need: a **staff** account, a **normal** account (the buyer), a venue you own, and Stripe in **test mode**. Optional sample events:
`sql_scripts/424_sample_events.sql` in the API repo (remove with `424_sample_events_remove.sql`). Use a private window for the buyer.

### 1. Create and publish (owner)
1. Sign in as the venue owner. Open `/portal/venue/<your-venue>` and choose to add an event.
2. Fill in title, description, start and end, doors, maximum occupancy, time zone and contact. Save as a draft. Publish: the page lists anything missing; fix it and publish again.
3. Open the event. Under **Schedule** add a weekly rule. Check the generated dates; cancel one date and see it marked cancelled.
4. Under **Tickets** add "General" (free, quantity 20) and "VIP" (for example $25, quantity 5, limit 4 per order). Try a quantity above capacity: it is refused.
5. Under **Hosts and roles** add the buyer's colleague (or any user) as **Check-in**.

### 1b. Create and publish as an artist
1. Sign in as a user who manages an artist (locally user 2 for Art by Em, or user 3 for Queen City Cirque). Open the artist portal, then **Events** in the nav (`/portal/artist/<slug>/events`).
2. **Create event**. Search for a venue by name and choose one (a public venue only). Fill in the details, Save draft, then Publish once the form lists nothing missing.
3. The same Tickets, Schedule, Hosts and Attendance panels appear. The event shows on `/artists/<slug>`, the venue page and `/events` once published.
4. A user who does not manage the artist gets a 404 on those pages. The venue's owners can see the event on their venue page but cannot edit it.

### 2. Roles
1. Sign in as the Check-in user: they can open `/check-in/<eventId>` but cannot edit the event or see the analytics panel (they see "Only event admins can see the numbers.").
2. Sign in as a user with no role: the portal event page is not available.

### 3. Discover
1. `/events`: the event is listed once at its next date. Search by title, pick a category, price (Free or Paid), city, state and dates. The URL changes and can be shared.
2. Note: the price shown is the lowest public ticket price, so an event with a free tier counts as Free.
3. `/events/calendar`: the dates appear on their days; use the arrows and Today. A cancelled date is not shown.
4. The venue page and the artist profile (if the event has an artist) list it. Search for the title in the header search and open the result.
5. Draft, cancelled and hidden-venue events never appear.

### 4. Free tickets (buyer)
1. Open `/events/<path>` signed out: choose tickets, and you are asked to sign in. Sign in as the buyer.
2. Pick a date and quantity, add to the cart, go to `/checkout/tickets`. The tickets are held with a 15 minute countdown.
3. Press **Get my tickets**. You see the confirmation. Check your email for the QR codes, `/tickets` for the tickets, and the bell for the notification.
4. Open a ticket: the identifier and the QR code are shown. Try buying more than the per-order limit: refused.

### 5. Paid tickets (buyer, Stripe test mode)
1. Add a VIP ticket and open `/checkout/tickets`. A card form appears once the tickets are held.
2. Pay with `4242 4242 4242 4242`, any future date, any CVC and ZIP. Tickets appear only after the payment succeeds.
3. Try again with the declined card `4000 0000 0000 0002`: you see an error and no tickets are issued, and the tickets stay held until the hold runs out.
4. Do not pay twice if you see "Your payment went through…": the tickets arrive in My tickets (the Stripe webhook finishes the order).

### 6. Overselling
Set a tier to 1 ticket. In two browsers add it to the cart and hold it: the second buyer is told it is sold out or that the tickets are held.

### 7. Check-in
1. As the Check-in user open `/check-in/<eventId>` on a phone and allow the camera.
2. Scan the buyer's QR: admitted, with the ticket type and name. Scan it again: "already used".
3. A ticket for another event or date is refused. Scanning long before the check-in window opens is refused with the time it opens.
4. Check-in staff can see a list of recent scans.

### 8. Reminders and notifications
A reminder is generated when an event starts within 24 hours, 2 hours or 30 minutes (the API checks every minute). Easiest test: edit an event
to start in about 25 minutes, wait a minute, and open the bell. The reminder is pinned and links to the ticket. Changing or cancelling the event
notifies ticket holders.

### 9. Refund (organizer)
There is no button for this yet: call `POST /api/event/{eventId}/tickets/{ticketId}/cancel` with an Admin or owner token. The Stripe dashboard shows a refund, the ticket becomes Refunded and
the seat is back on sale. Used tickets cannot be cancelled.

### 10. Analytics and staff report
1. Open the event as owner: the **Attendance and sales** panel shows capacity, sold, remaining, checked in, attendance, no-shows, revenue and fees, by ticket type, sales by day and check-ins by hour.
2. As staff open `/portal/staff/events`: totals for the range, a green "agree" banner when tickets match the ledger, and a warning with **Try again** if any ledger posting failed. A normal user gets a 404.

## API smoke test (no login needed)

Run against the local API (`http://localhost:5000`). Expected results:

| Request | Expect |
| --- | --- |
| `GET /api/event/discover` and with `free`, `q`, `state` | 200 and a list of public events only |
| `GET /api/event/calendar?from=2026-12-01&to=2027-01-15` | 200 and one row per date |
| `GET /api/event/calendar` with a range over 62 days | 400 |
| `GET /api/eventcategory` | 200 |
| `GET /api/event/{id}/analytics`, `/api/staff/event-report`, `/api/notifications`, `POST /api/cart/tickets/payment`, `POST /api/order/place-order` | 401 without a token |
| `POST /api/webhooks/stripe/tickets` with no or a wrong signature | 400 |

## Known gaps

Reminder emails (reminders are in-app only), event pictures on the discovery cards, a sales trendline chart, verifying merchandise payments,
posting refunds to the ledger, and automatic refunds when a whole event is cancelled. The old generic `/events/create` and `/events/update` pages are
legacy and not part of this feature; artists create events from their portal (#479).
