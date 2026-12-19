# Businesses

A business is the legal or financial organization behind artists and venues (GitHub issue #250). This page covers what the website does;
API details live in the `tag-api` repo: `docs/business-entities-api.md`.

## What it does (stories #483, #484)

| Page | What people can do |
| --- | --- |
| `/portal/business` | See the businesses they created, with structure and masked tax identifiers. Linked from the portal home. |
| `/portal/business/new` | Create a business: names, country, state or province, structure, registration number, formation date, status, tax classification and tax identifiers. |
| `/portal/business/<id>` | Edit a business. Only its creator and TAG staff can open it; anyone else gets a 404. |

The country decides which structures and tax identifier types are offered. They come from `GET /api/Business/profiles`, so a new country
needs database rows only. Changing the country clears the structure and tax identifiers.

Saved tax identifiers are never sent back to the browser, only their last four characters. On edit, leave a value blank to keep it.

Owners, employees and roles are managed on the edit page (#485); the artist and venue links arrive in #486.

## People (#485)

On `/portal/business/<id>` a People section lists everyone connected to the business. Each person is a TAG member (added by user id) or
an external contact (name, email, phone).

- **Roles:** checkboxes (Administrator, Manager, Authorized representative, Officer, Director, Contractor, Employee, Booking manager,
  Venue manager, Financial manager, Other). Only members can be administrators. Administrators can open and edit the business.
- **Ownership:** role, optional percentage, effective date, optional end date. The form warns when active percentages would pass 100.
- **Employment:** status, job title, hire date, optional end date.

Being an owner or employee gives no access by itself. Ownerships and employments are added and removed; to change one, remove it and add
it again (the API also supports editing).

## Payment information (#493)

The business form has a Payment information section: payee name, recipient type (Individual or Business), preferred payment method,
preferred settlement currency, and, when editing, the owner who receives payments. All are optional. The owner list contains people
with at least one ownership; add owners in the People section and reload the page to choose them. Bank account details are not
collected on the website. The API repo documents the fields and how payroll, payouts and tax reporting can build on them.

## Hardening and polish (#494)

- **Reveal a tax ID:** on `/portal/business/<id>`, each saved tax identifier has a Reveal button. It shows the full value for 30 seconds
  (or until you press Hide). Each reveal is recorded in the audit log with who and which business, never the value. Only people who can
  manage the business can reveal.
- **Edit in place:** ownerships and employments now have an Edit button next to Remove. The percentage check ignores the row being edited.
- **Find a member:** adding a TAG member now searches by name or username (two letters minimum) instead of asking for a user id. Normal users only
  find public members and never see emails.
- **Staff list:** `/portal/staff/businesses` (linked from the staff menu) lists every business with search and Load more. Staff only; it
  never shows tax identifiers.

## Artists and venues (#486)

- **Artist:** on `/portal/artist/<slug>/edit`, in the business details step, a Businesses section lists the linked businesses and lets
  you link one of your own, remove a link, or add a new business.
- **Venue:** the same Businesses section is on `/portal/venue/<slug>`.
- **Business:** `/portal/business/<id>` lists the linked artists and venues.

You can only link a business you manage to an artist or venue you manage. Either side can remove a link. One business can operate
several artists and venues, and an artist or venue can have several businesses.

The old artist fields (Business Entity Type, Formally Incorporated, Year Incorporated) are legacy and now optional; use Businesses
instead. The API repo documents the backfill script that turns existing values into businesses.

## Code

- `utils/business-form.js` (tests in `utils/business-form.test.js`): form defaults, validation and request building.
- `utils/business-people.js` (tests in `utils/business-people.test.js`): people, ownership, employment and role helpers.
- `utils/business-links.js` (tests in `utils/business-links.test.js`): link lists and URLs.
- `utils/business-staff.js` (tests in `utils/business-staff.test.js`): staff list URL and paging.
- `pages/portal/staff/businesses/`: the staff list.
- `components/portal/BusinessForm.js`: the shared create and edit form. `components/portal/BusinessPeoplePanel.js`: the People section.
  `components/portal/BusinessLinksPanel.js`: the Businesses section used on artist and venue pages.
- `pages/portal/business/`: list page and the create/edit page.

## How to test

1. Sign in and open `/portal/business`. With no businesses it says so.
2. Choose Add a business. Leave the legal name empty and save: an error is shown.
3. Fill in a US LLC with an EIN `12-3456789` and save. You return to the list with a success message and see `EIN •••• 6789`.
4. Edit it, change the public name and leave the EIN blank. Save: the EIN is still `•••• 6789`.
5. Enter an invalid EIN such as `123`: the API rejects it with a message.
6. Switch the country to Canada: structures change and tax identifiers clear. Add a provincial registration without a province: an error.
7. Sign in as another user and open `/portal/business/<id>`: 404.
