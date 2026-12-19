# Businesses: owners, employees and linked artists and venues

GitHub feature #250 (stories #483, #484, #485, #486, #493, #494). This page describes everything the website does for businesses and how to
test each part by hand. The API side (tables, scripts, endpoints, rules) is in the `tag-api` repo: `docs/business-entities-api.md`.

## 1. What a business is

Artists and venues often operate through a real-world business: a sole proprietor, a band LLC, a collective, a corporation that owns
several venues. A **business** records that organization once, and any number of artists and venues can be linked to it.

| Term | Meaning |
|---|---|
| Business | Legal name, public name, trade (DBA) name, country, state or province, structure, registration number, formation date, status, tax classification, tax identifiers, payment preferences. |
| Structure | The kind of business allowed in its country (for example LLC, Partnership, Corporation (Federal)). Comes from the country profile. |
| Tax identifier | EIN or TIN (US); Business Number, GST/HST or provincial registration (Canada). Stored encrypted, shown masked. |
| Person | Someone connected to a business: a TAG member or an external contact (name, email, phone). |
| Ownership | A person's ownership role, optional percentage and dates. |
| Employment | A person's status, job title and dates. |
| Role | An administrative role of a person (Administrator, Manager, and so on). |
| Link | The connection between a business and an artist or venue. Many to many. |

Ownership, employment and roles are **independent**. One person can be an owner, an employee and an administrator at once, and none of
them implies another.

## 2. What was built

| Area | Pages and behavior | Story |
|---|---|---|
| Country profiles | Structures and tax identifier types per country (US and Canada). A new country needs database rows, not code. | #483 |
| Create, edit, list | `/portal/business`, `/portal/business/new`, `/portal/business/<id>`. Validation per country. Tax IDs encrypted. | #483, #484 |
| People | People section: members and external contacts, ownership, employment and roles. | #485 |
| Artist and venue links | Businesses section on the artist edit page and the venue portal page, and a list on the business page. | #486 |
| Legacy artist fields | The old Business Entity Type fields are optional and labelled legacy. A script converts existing values into businesses. | #486 |
| Payment information | Payee, recipient type, payment method, settlement currency and the owner who receives payments. | #493 |
| Hardening | Audited tax ID reveal, edit ownerships and employments in place, member search, staff list of all businesses. | #494 |

## 3. Who can do what

| Action | Business creator | Administrator of the business | Other owner or employee | Staff | Anyone else |
|---|---|---|---|---|---|
| See the business in `/portal/business` | Yes | Yes | No | Via the staff list | No |
| Open, edit, reveal tax IDs, manage people and payment info | Yes | Yes | **No** | Yes | No (404) |
| Link a business to an artist or venue | Needs to manage **both** sides | Needs to manage both sides | No | Yes | No |
| Remove a link | Managers of **either** side | Same | No | Yes | No |
| Staff list of all businesses | No | No | No | Yes | No (404) |

- "Administrator" is a TAG member who has the Administrator role on that business. Only members can be administrators.
- Managing an artist means being staff or being linked to the artist. Managing a venue means being a venue owner or staff.
- Anyone without access gets **404**, never 403, so the existence of a business is not revealed.
- Other roles (Manager, Booking manager, Financial manager and so on) are recorded for information. They give **no** extra access yet.

## 4. Before you test

1. Run the database scripts in `tag-api/sql_scripts/` on your local database, in order: `442_business_entities.sql`, `443_business_people.sql`,
   `444_business_links.sql`, `446_business_payment_info.sql`. Every script is safe to run twice. `445_business_backfill_from_artists.sql`
   is a data script used only in test H.
2. Restart the API so it picks up the new code.
3. Have these accounts ready: **Staff** (a user with Moderator set), **Owner** (an ordinary user who owns an artist and a venue), and
   **Other** (a second ordinary user who owns nothing of Owner's). For the member tests you also need a third user with a public profile.
4. Run each test in a signed-in browser. API addresses (for example `/api/Business/5`) can be pasted into the address bar while signed in.

To look at the data, run SQL on the local database. Useful checks are shown in the tests. Never run test or remove scripts against a
shared or production database.

## 5. Test guide

Each test lists steps and the expected result. Do them in order; later tests reuse what earlier ones create.

### A. Entry and empty list
1. Sign in as **Owner** and open `/portal`. A **Business Portal** card is shown. Click it.
2. Expected: `/portal/business` shows "My Businesses" and "You have not added a business yet." (for an account with none), plus **Add a business** and **Portal home** buttons.
3. Sign out and open `/portal/business`. Expected: you are sent to sign in, then back to the page.

### B. Create a business
1. Click **Add a business**. Expected: the form has Identity, Structure and registration, Tax information and Payment information sections, with Country set to US.
2. Leave **Legal business name** empty and click **Create business**. Expected: an error list says "Legal name is required." and "Choose a business structure."
3. Enter Legal name `Test Band LLC`, Public name `Test Band`, State `GA`, Structure **LLC**, Formation date in the past, Status Active.
4. Under Tax information, choose **Add a tax identifier** and add **Employer Identification Number (EIN)** with value `123`. Click **Create business**.
   Expected: the API rejects it with a message saying the EIN is not in a valid format. Nothing is created.
5. Change the value to `12-3456789` and click **Create business**.
   Expected: you return to `/portal/business` with "Business created.". The card shows **Test Band**, status Active, the legal name, structure and `US, GA`, and `Tax IDs: EIN •••• 6789`.
6. Check the database: `SELECT "BusinessEntityID","LegalName","CreatedByUserID" FROM "BusinessEntities" ORDER BY 1 DESC LIMIT 1;` shows your user id as creator.
   `SELECT "TypeCode","LastFour","EncryptedValue" FROM "BusinessTaxIds" ORDER BY 1 DESC LIMIT 1;` shows `6789` and an unreadable encrypted value, **not** `12-3456789`.
7. Try a formation date in the future, or before 1800. Expected: "Formation date is not valid."

### C. Country behavior and tax identifiers
1. Open Add a business again. Change **Country** to Canada. Expected: Structure options switch to Canadian ones (Corporation (Federal), Corporation (Provincial) and so on) and any tax identifiers you added are cleared.
2. Add **Provincial Tax Registration** and leave the province empty, then create. Expected: "needs a province or state."
3. Enter province `BC` and value `PST-1234-5678`. Add **GST/HST Number** with `123456789RT0001` and **Business Number (BN)** with `123456789`. Expected: they are accepted. `123RT1` for GST/HST is rejected.
4. Add the same tax identifier type twice (provincial with the same province). Expected: "listed more than once."
5. Check formats: US **TIN** accepts `123-45-6789` and `123456789`; EIN accepts `12-3456789` and `123456789`.
6. Create a Canadian business, for example `Test Co-op` with structure **Cooperative**. Expected: it appears in the list as `CA`.

### D. Edit and tax identifier handling
1. In the list, click **Edit** on Test Band. Expected: the form is filled in. The EIN row says "Saved •••• 6789, enter to replace" and the value box is empty. The full value is never in the page.
2. Change Public name to `Test Band Studio` and save with the EIN left blank. Expected: "Business updated." The list still shows `EIN •••• 6789`.
3. Edit again, type a new EIN `98-7654321` and save. Expected: the list shows `EIN •••• 4321`.
4. Edit again and click **Remove** on the EIN row, then save. Expected: no tax IDs are shown. Add one back for the next tests.
5. **Reveal:** open Edit and click **Reveal** next to a saved tax ID. Expected: the full value appears in a box with a **Hide** button, and disappears by itself after 30 seconds.
6. Check the audit trail:
   `SELECT "LogTimestamp","UserID","LoggedData" FROM "Logs" WHERE "Tags" LIKE '%entity=business;event=taxid%' ORDER BY "LogTimestamp" DESC;`
   Expected: one row per reveal with your user id, the business id and the type. The tax ID value is **not** in the log.
7. Open `/api/Business/<id>/tax-ids/EIN` in the address bar as the creator. Expected: JSON with the value and a `no-store` header (check in developer tools). As **Other**: 404.

### E. Payment information
1. Open Edit on a business. In **Payment information** fill: Payee name `Test Band LLC`, type **Business**, method **Wire transfer**, currency **CAD**. Save.
   Expected: after reopening, the values are still set. Bank account details are never asked for.
2. Create a brand new business: the section says the owner who receives payments is chosen after creation.
3. On an existing business with no owners, the **Owner who receives payments** list is empty and says to add an owner first.
4. After doing test F (adding an owner), reload the business page. Expected: the owner is in the list. Select them and save; it persists.
5. A person with no ownership (an employee only) is **not** in the list. Calling `PUT /api/Business/<id>` with their person id as `paymentRecipientPersonId` returns 400 ("must be an owner of this business").
6. Remove that owner's last ownership (test F). Reload. Expected: the recipient is back to "Not set".

### F. People: external contacts, members, ownership, employment, roles
Open `/portal/business/<id>` for a business you manage and scroll to **People**. It says "No people added yet." for a new business.

**External contact**
1. Choose **External contact**, enter Name `Pat Doe`, Email `pat@example.com`, Phone `+1 (404) 555-0100`, click **Add person**. Expected: a card appears, "External contact · pat@example.com · +1 (404) 555-0100".
2. Try an empty name, email `not-an-email`, and phone `abc`. Expected: "Name is required.", "Email is not valid.", "Phone number is not valid."

**TAG member (search)**
3. Choose **TAG member**. Type one letter and press **Search**. Expected: "Type at least two letters."
4. Type two or more letters of a public member's name or username and press **Search** (or Enter). Expected: matching members listed by name and `@username`. **No emails** are shown to non-staff.
5. Click a result: "Selected: …" with a **Change** button. Click **Add person**. Expected: the member's card shows their username and "TAG member". Adding the same member again fails with "That member is already listed for this business."
6. Search for a name that does not exist: "No members found."

**Ownership**
7. On Pat's card under **Ownership**, choose role **Partner**, percent `60`, an effective date, and click **Add ownership**. Expected: it is listed as "Partner 60%, since <date>".
8. Add a second person and give them **Partner** at `41`. Expected: the form warns "Active ownership percentages cannot add up to more than 100."
9. Set `40` instead. Expected: it is saved. Now add `50` with an **End date in the past**. Expected: it is saved, because it is no longer active.
10. Leave the percent empty. Expected: it is saved without a percentage.
11. Set an end date before the effective date. Expected: "End date cannot be before the effective date."

**Edit in place**
12. Click **Edit** next to an ownership. Expected: the row turns into a form with the saved values. Change the percent and click **Save**; the list updates. Changing to a value that pushes the total over 100 is refused, but keeping the same value is allowed (the row does not count against itself). **Cancel** closes the form.

**Employment**
13. Under **Employment**, choose status **Active**, job title `Booker`, a hire date, click **Add employment**. Expected: "Booker, Active, from <date>".
14. Click **Edit**, change status to **Former** and add an end date, **Save**. Expected: updated. An end date before the hire date is refused.

**Roles**
15. Tick **Administrator** and **Booking manager** on the member's card. Expected: both stay ticked after a reload.
16. On the external contact, **Administrator** is disabled with "Only TAG members can be administrators."
17. Sign in as that member. Expected: the business now appears in `/portal/business` and they can open and edit it (they are an Administrator).
18. Sign in as a person who is only an **owner or employee** (no Administrator). Expected: `/portal/business/<id>` is a 404. Untick Administrator for the member and they lose access.

**Remove**
19. Click **Remove** on an ownership or employment. Expected: it disappears.
20. Click **Remove** on a person and confirm. Expected: the person and all their ownerships, employments and roles are gone. If they were the payment recipient, the recipient is cleared.

### G. Link businesses to artists and venues
1. As **Owner**, open an artist you own at `/portal/artist/<slug>/edit` and click the **3. Business Details** step button (the page always opens on step 1). Under **Businesses** it says "No business linked yet."
2. In **Link one of your businesses**, choose a business and click **Link**. Expected: it appears with its status and **Open** and **Remove** buttons. Reload: it is still there.
3. Open `/portal/business/<id>` for that business. Under **Artists and venues** the artist is listed and links to its portal page.
4. Open a venue you own at `/portal/venue/<slug>`. The **Businesses** section is at the top. Link the **same** business. Expected: the business page now lists the artist and the venue.
5. Link a second business to the same artist. Expected: one artist can have several businesses; one business can have several artists and venues.
6. A business with status **Dissolved** is not offered in the dropdown.
7. Click **Remove** on a link and confirm. Expected: it disappears from the artist page and from the business page.
8. Sign in as **Other**. They cannot see Owner's business in their dropdown. Calling `POST /api/Business/<ownersBusinessId>/artists/<otherArtistId>` as Other returns 404.
9. Check the database: `SELECT * FROM "BusinessEntityArtists";` and `SELECT * FROM "BusinessEntityVenues";` show the links.
10. An artist or venue owner can remove their link to a business they do **not** control (it was linked by someone else). A person who manages neither side gets 404.

### H. Legacy artist fields and backfill (local database only)
1. On the artist edit page, click **3. Business Details**. The old fields are labelled **Business Entity Type (legacy)** and **Formally Incorporated**. Clear both and save (the step still needs the artist's city, state or province, country and zip). Expected: it now saves. The two legacy fields are no longer required.
2. Set **Business Entity Type** to LLC and the country to `United States`, save.
3. Read the header of `445_business_backfill_from_artists.sql`, then run it on your **local** database.
4. Expected: a business named after the artist, structure LLC, created by the artist's owner, and linked to the artist (the link shows in the artist's Businesses section and the owner's `/portal/business`).
   `SELECT "Source" FROM "BusinessEntityArtists";` shows `backfill`.
5. Run it a second time. Expected: nothing is added.
6. Mapping check: `corporation` and `other` become structure Other, `sole-proprietorship` stays Sole Proprietorship, an artist in another country or with no linked user is skipped.
7. Undo with `445_business_backfill_from_artists_remove.sql` on the local database. It deletes only the businesses it created, unless they have since gained other links or people.

### I. Staff list
1. Sign in as **Staff** and open `/portal/staff`. A **Businesses** entry is in the staff navigation bar. Open `/portal/staff/businesses`.
2. Press **Search** with the box empty. Expected: every business in a table (name, country, structure, status, artist count, venue count, creator). **No tax IDs** are shown.
3. Search by part of a legal, public or trade name. Expected: only matches. A name that does not exist shows "No businesses found."
4. With more than 25 businesses, **Load more** adds the next page without repeating rows.
5. Click **Open**. Expected: staff can open and edit any business.
6. Sign in as **Owner**. `/portal/staff/businesses` is a 404, and `/api/Business/all` is a 404.

### J. Access and security checks
1. Sign out, then open `/portal/business/<id>`: redirected to sign in. Open `/api/Business` signed out: 401.
2. As **Other**, open `/portal/business/<ownersBusinessId>`, `/api/Business/<ownersBusinessId>`, `/api/Business/<ownersBusinessId>/people` and `/api/Business/<ownersBusinessId>/links`. Expected: all 404.
3. As **Other**, open `/portal/business/abc` or `/portal/business/-1`. Expected: 404.
4. As a business **owner or employee** without the Administrator role, repeat step 2. Expected: 404. Ownership and employment never grant access.
5. In developer tools, a tax ID response body from the list or edit page never contains the full value; only `lastFour`.
6. Try markup in names, for example `<script>alert(1)</script>` as a legal name. Expected: it is shown as plain text everywhere and nothing runs.
7. Unreadable stored tax ID (only if the encryption keys changed): Reveal shows an error message and the page still works.

## 6. Pages and components

| Path | What it is |
|---|---|
| `pages/portal/business/index.js` | List of my businesses. |
| `pages/portal/business/[id].js` | Create (`new`) and edit page. Loads profiles, payment options, linked artists and venues, and the owner list. |
| `components/portal/BusinessForm.js` | The create and edit form, including payment information and tax ID reveal. |
| `components/portal/BusinessPeoplePanel.js` | People section: members, contacts, ownership, employment, roles, member search, inline edit. |
| `components/portal/BusinessLinksPanel.js` | Businesses section used on the artist edit page and the venue portal page. |
| `pages/portal/staff/businesses/index.js` | Staff list of all businesses. |
| `pages/portal/artist/[slug]/edit/index.js`, `pages/portal/venue/[slug]/index.js` | Include the links panel. |
| `utils/business-form.js`, `business-people.js`, `business-links.js`, `business-staff.js` | Pure helpers (validation, request building, URLs). Each has a `.test.js` next to it. |

## 7. API used by the pages

All endpoints need sign-in; the caller always comes from the token. Full details are in the `tag-api` doc.

| Endpoint | Used for |
|---|---|
| `GET /api/Business/profiles`, `GET /api/Business/payment-options` | Country structures and tax types; payment lists. |
| `GET /api/Business`, `GET /api/Business/<id>`, `POST /api/Business`, `PUT /api/Business/<id>` | List, read, create, update. |
| `GET /api/Business/<id>/tax-ids/<type>?region=` | Reveal one tax ID (audited). |
| `GET/POST /api/Business/<id>/people` and the nested `PUT`, `DELETE`, `ownerships`, `employments`, `roles` routes | People section. |
| `GET /api/search/user?q=` | Member search (existing endpoint). |
| `GET /api/Business/<id>/links`, `for-artist/<id>`, `for-venue/<id>`, `POST`/`DELETE` `<id>/artists/<id>` and `<id>/venues/<id>` | Links. |
| `GET /api/Business/all` | Staff list. |

## 8. Automated tests

- Web: `node --test utils/business-form.test.js utils/business-people.test.js utils/business-links.test.js utils/business-staff.test.js`
  (3 older tests about session cookie chunking fail on main and are unrelated.)
- Lint and build: `npx eslint <files>` and `npx next build`.
- API (in `tag-api`): `cd tag-web-api\tag-web-api\tests; dotnet test -c Release --filter "FullyQualifiedName~Business"`.
  The access matrix is `35_BusinessAccessTests.cs`.

## 9. Known limits and not built yet

- **Role permissions:** only Administrator gives access. Other roles are labels for now.
- **Tax classification** is free text, not a per-country list.
- **Countries:** only US and Canada. A new country is added with database rows; there is no admin screen yet.
- **No delete or archive** of a business. Use the Status field.
- **Owner who receives payments:** after adding an owner, reload the page to see them in the list.
- **Reveal:** if you edit a saved tax ID's province before pressing Reveal, the lookup misses and shows an error.
- **Currencies, payment methods and employment statuses** are lists in the API code, not database data.
- **End-to-end browser tests** and accessibility audits are not set up in this repo. Everything above is tested by hand.

## 10. Deployment notes

- Run the SQL scripts `442`, `443`, `444` and `446` (all safe to re-run) before deploying the API. `445` is optional and changes data: check how
  many artists have a Business Entity Type first, and read its header.
- Tax IDs are encrypted with ASP.NET Data Protection. Keep the key ring on persistent storage that all API instances share. If the keys are
  lost, stored tax IDs cannot be read and Reveal returns an error.
- No new packages were added by this feature.

## 11. Troubleshooting

| Symptom | Likely cause |
|---|---|
| Business pages show "Business profiles could not be loaded" | The API is not running, or script 442 has not been applied. |
| 500 when saving or listing | A script is missing (check 443, 444 and 446) or the API was not restarted. |
| Every business is a 404 for the creator | Signed in as a different user than the creator, or the session expired. |
| The member search finds nobody | Non-staff only find public members and need at least two letters. |
| The owner list for payments is empty | The person has no ownership yet, or the page needs a reload after adding one. |
| Reveal shows an error | The tax ID was edited, the keys changed, or you lost access. |
