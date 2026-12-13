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

Owners, employees, roles and the artist and venue links arrive in later stories (#485, #486).

## Code

- `utils/business-form.js` (tests in `utils/business-form.test.js`): form defaults, validation and request building.
- `components/portal/BusinessForm.js`: the shared create and edit form.
- `pages/portal/business/`: list page and the create/edit page.

## How to test

1. Sign in and open `/portal/business`. With no businesses it says so.
2. Choose Add a business. Leave the legal name empty and save: an error is shown.
3. Fill in a US LLC with an EIN `12-3456789` and save. You return to the list with a success message and see `EIN •••• 6789`.
4. Edit it, change the public name and leave the EIN blank. Save: the EIN is still `•••• 6789`.
5. Enter an invalid EIN such as `123`: the API rejects it with a message.
6. Switch the country to Canada: structures change and tax identifiers clear. Add a provincial registration without a province: an error.
7. Sign in as another user and open `/portal/business/<id>`: 404.
