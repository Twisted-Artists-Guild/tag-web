# Favorites

GitHub feature #142 (stories #521 to #527). Members save artists, listings, venues and events with a star, and see them in the left
navbar. This page describes everything that was built, every change made in both repos, and how to test each part by hand.

The API side (endpoints, rules, database) is in the `tag-api` repo: `docs/favorites-api.md`.

## 0. Summary

| Story | Repo | What it adds |
|---|---|---|
| #521 | API | `UserFavorites` table (script 447) and `api/favorites` (add, remove, list, `seed-navbar`). |
| #522 | Web | The star on artist and listing cards, with one shared favorites list per page. |
| #523 | Web | The star on venue cards and pages and on event cards and pages. |
| #524 | Web | The real "Your favorites" list in the left navbar (the demo data is gone). |
| #525 | Web | The first version of this guide. |
| #526 | Web | The star on the event calendar, the venue page's event list and the small artist card (search results). |
| #527 | API | Removal of the old, unused favorites controller, model and table (script 448). |

| Who | Can |
|---|---|
| Signed-out visitor | See stars (all hollow). Clicking one goes to sign-in and back. |
| Signed-in member | Save and remove their own favorites, and see them in the navbar. |
| Anyone else | Cannot read or change another member's favorites. The API uses the sign-in, never an id from the page. |

## 1. How it works

- A **star** button (hollow = not saved, filled = saved) appears wherever an artist, listing, venue or event is listed:

  | Place | Star on |
  |---|---|
  | Artist card (`/artists`, artist cards elsewhere) | The artist, in the card header |
  | Small artist card (search results) | The artist, top right |
  | Listing card and small listing card | The listing, in the card header |
  | Venue card (`/venues`) and venue page | The venue |
  | Event card (`/events`), event page, artist page "Upcoming Events" | The event |
  | Event calendar (`/events/calendar`) | Each event in a day cell |
  | Venue page "Upcoming events" list | Each event |

- All stars on a page share one list, loaded **once** when the member is signed in (`GET /api/favorites`), not once per card.
- Clicking a star changes it **at once** (optimistic). If the API refuses, the star goes back and a short red message appears next to it for five seconds.
- A signed-out member who clicks a star is sent to sign-in and brought back to the same page. Signing out hides all saved stars.
- The **left navbar** (browse panel, "Your favorites") shows the member's real favorites, grouped **Artists, Art listings, Venues, Events**, newest first (up to 20 per group). It loads when the member is signed in and reloads each time a star is changed anywhere on the page. Events that have ended and items that are no longer public are left out of the panel (they stay saved).
- Only **public** items can be favorited (published and not moderation-blocked; events must be Published). Each member can save up to 500.

## 2. What changed, repo by repo

### tag-api
| Change | Detail |
|---|---|
| `sql_scripts/447_user_favorites.sql` (+ `_remove`) | New `"UserFavorites"` table: id, `UserID` (cascade delete), `TargetType` (Artist, Listing, Venue, Event, checked), `TargetID`, `FavoriteDate`. Unique index on user + type + target; index on user + date. Idempotent. |
| `Models/UserFavorite.cs`, `Configurations/UserFavoriteConfiguration.cs`, `Data/TAGDBContext.cs` | The model, its EF configuration and the `DbSet`. |
| `Controllers/FavoritesController.cs` | `api/favorites`: `POST` add, `DELETE {type}/{id}` remove, `GET` list (optional `type`), `GET seed-navbar`. The member always comes from the token. |
| `tests/41_FavoritesTests.cs` | 11 xUnit tests. |
| `sql_scripts/448_drop_unused_linker_user_favorites.sql` | Drops the old `Linker_UserFavorites` table **only if it is empty**; keeps it (with a notice) if it has rows. Idempotent. |
| Removed | `LinkerUserFavoriteController` (`api/Linker_UserFavorite`, unsecured and unused), its model, configuration and `DbSet`. |
| `docs/favorites-api.md` | API reference. |

### tag-web
| Change | Detail |
|---|---|
| `utils/favorites.js` (+ test) | Pure helpers: keys, request builders, error messages, labels, and `navbarFavoriteGroups` (which also refuses unsafe links and image addresses). |
| `components/favorites/FavoritesContext.js` | `FavoritesProvider` (mounted in `pages/_app.js`) and `useFavorites()`: the shared list, optimistic toggle (`toggleFavorite(type, id, desired?)`), error, and a `version` counter that rises after each saved change. |
| `components/favorites/FavoriteButton.js` | The star: accessible label, `aria-pressed`, sign-in redirect. |
| `components/cards/UnifiedCard.js` | New props `favoriteTargetType` and `favoriteTargetId` show the star in the card header. Set by `card_artist.js`, `card_listing.js`, `card_listing_small.js`. |
| `components/cards/card_artist_small.js` | Star on the small artist card (search). |
| `components/venues/VenueCard.js`, `VenueProfile.js` | Venue star (card, page) and stars on the page's event list. |
| `components/events/EventDiscoveryList.js`, `pages/events/[path].js`, `pages/events/calendar.js` | Event stars (list, page, calendar). The discovery list is also what the artist page uses for "Upcoming Events". |
| `components/Sidebar-left.js` | "Your favorites" now loads `GET /api/favorites/seed-navbar`, reloads on `version`, removes with `toggleFavorite(type, id, false)`, and shows an empty or error message. The demo data was removed. |

## 3. Before you test

1. Run, in order, on your **local** database (each is safe to run twice): `tag-api\sql_scripts\447_user_favorites.sql`, then `448_drop_unused_linker_user_favorites.sql`. Restart the API and the site.
2. Have **two** signed-in users (for example in two browsers, call them A and B), at least one published artist with a published listing, one published venue and one upcoming published event (ideally one by that artist and at that venue, so it also shows on the artist and venue pages).
3. Useful checks on the local database:
   - `SELECT "UserFavoriteID","UserID","TargetType","TargetID","FavoriteDate" FROM "UserFavorites" ORDER BY 1 DESC LIMIT 10;`
   - Is the old table gone: `SELECT to_regclass('public."Linker_UserFavorites"');` returns empty (null).
   - Clean up after testing: `DELETE FROM "UserFavorites" WHERE "UserID" = <your test user id>;`
4. API calls in the checks below are run from the browser developer console on a site page while signed in (the site sends your sign-in).

## 4. Test guide

### A. Save and remove (artist and listing cards)
1. Signed in as A, find an **artist card** (for example `/artists`). In its header you see the star (tooltip "Add <name> to favorites").
2. Click it. Expected: it turns filled and yellow at once, and the tooltip reads "Remove <name> from favorites".
3. Check the database. Expected: a row with `TargetType` = `Artist`, the artist's id and **A's** user id.
4. Reload the page. Expected: the star is still filled.
5. Click it again. Expected: hollow, and the row is gone.
6. Repeat on a **listing card** (full card on a listing page or list, and the small card). Expected: the same with `TargetType` = `Listing`.

### B. The same item on several cards
1. Favorite a listing on a page that shows it twice (for example a list and a detail card). Expected: both stars fill at once.

### C. Signed out
1. Sign out and look at any cards. Expected: every star is hollow.
2. Click a star. Expected: you go to the sign-in page, and after signing in you return to the same page. The click did **not** save anything.

### D. Errors
1. In the browser developer tools set the network to **Offline**, then click a star. Expected: it fills, then goes back to hollow and a red message "Could not update your favorites. Please try again." shows for about five seconds. Nothing is saved.
2. Back online, click again. Expected: it saves.

### E. Accessibility
1. Press **Tab** to focus a star and **Enter** or **Space** to toggle it. Expected: it works, and a screen reader announces "Add <name> to favorites" and its pressed state.

### F. Venues and events
1. Open `/venues`. Each venue card has a star at its top right. Click one. Expected: filled, and a row with `TargetType` = `Venue`.
2. Open that venue's page (`/venue/<slug>`). Expected: its star, next to **All venues**, is already filled. Click it to remove it; going back to `/venues` shows the card star hollow.
3. Open `/events`. Each upcoming event card has a star next to the date. Click one. Expected: filled, and a row with `TargetType` = `Event`.
4. Open that event (**Details & tickets**). Expected: the star beside the title is filled. Toggle it and check the table again.
5. A venue that is not public (preview mode) shows **no** star.
6. All four types keep their state after a reload.

### G. The navbar list
Open the left browse panel (the panel icon in the header, or the search button).
1. With **no favorites**, signed in. Expected: no "Your favorites" section, and the line "No favorites yet. Tap the star on an artist, listing, venue or event to save it here."
2. Favorite one artist, one listing, one venue and one upcoming event. Expected, with no reload: the "Your favorites" section appears with groups **Artists, Art listings, Venues, Events**, each with the name and a picture or initials. The newest is first inside a group.
3. Click an entry. Expected: you go to that artist, listing, venue or event page.
4. Click the **x** on an entry. Expected: it disappears, the row is removed from `"UserFavorites"`, and that item's star on the page turns hollow. Un-starring an item on the page removes it from the panel the same way.
5. **Ended events:** in SQL set a saved event to the past (`UPDATE "Events" SET "EndTime" = now() - interval '1 day' WHERE "EventID" = <id>;`) and reload. Expected: it is gone from the panel, but `"UserFavorites"` still has it. Put the time back afterwards.
6. **No longer public:** unpublish a saved artist (or block it). Expected: it leaves the panel after reload and returns when it is public again.
7. **Reload and sign-in:** reload and sign out/in. Expected: the list is the same; signed out, the section is hidden.
8. **Another member:** sign in as B. Expected: only B's favorites show.
9. **Failure:** with the API stopped (or network offline), reload. Expected: the panel still opens, shows "Could not load your favorites right now...", and search and featured listings still work.

### H. Privacy and API rules
Run these in the console as the signed-in test user (replace ids).
1. **Only your own.** Favorite an artist as A. As B, `fetch('/api/favorites').then(r=>r.json())` does not contain it. `fetch('/api/favorites/Artist/<id>',{method:'DELETE'}).then(r=>r.status)` returns 204, but A's row is still in the table.
2. **No spoofing.** `fetch('/api/favorites?userId=<A id>')` still returns only the caller's list; there is no user id in any favorites call.
3. **Validation.** `POST /api/favorites` with `targetType:'Planet'` returns **400**. With an id that does not exist, an unpublished or blocked artist, or a draft event it returns **404**.
4. **Repeat safely.** Posting the same favorite twice returns 201 then 200 and leaves one row.
5. **Signed out.** `fetch('/api/favorites').then(r=>r.status)` returns **401**.
6. **Limit.** A member can save 500 favorites; the next returns 409 with "You can save up to 500 favorites. Remove some to add more." (Test with SQL inserts of fake rows for your own test user and delete them afterwards.)

### I. The calendar, venue events and search (story #526)
1. Open `/events/calendar` on a month with events. Each event in a day cell has a small star after its title. Click one. Expected: it fills, a row with `TargetType` = `Event` appears, and the page does **not** navigate to the event. Click the title: it opens the event.
2. Go to the next and previous month and back. Expected: the stars keep their state, and the same event in the list view (`/events`) is also filled.
3. Open a venue page that has "Upcoming events". Expected: each event has a star. Toggle one and confirm the row in the table.
4. Open an **artist page** that has upcoming events. Expected: the "Upcoming Events" cards have stars (they come from the shared event list), and the artist card at the top has its star.
5. Open `/search`, search for an artist. Expected: the small artist card has a star at its top right. Click it: filled, a row with `TargetType` = `Artist`, and the card link still works when you click elsewhere on the card.
6. Open the left panel. Expected: everything starred in this test shows up, and removing from the panel un-fills the stars on the page.

### J. The old favorites code is gone (story #527)
1. `SELECT to_regclass('public."Linker_UserFavorites"');` returns empty after running script 448.
2. `fetch('/api/Linker_UserFavorite').then(r=>r.status)` returns **404** after the API restart (the controller no longer exists).
3. Run script 448 a second time. Expected: no error ("does not exist; nothing to do").
4. (Optional, local only) Create a throwaway table of that name with one row, run script 448, and confirm the notice says it was **kept**. Remove your throwaway table afterwards.

## 5. Automated tests

- Web: `node --test utils/favorites.test.js` (8 tests: keys, requests, messages, navbar groups and link/image safety).
- API (in `tag-api`): `cd tag-web-api\tag-web-api\tests; dotnet test -c Release --filter "FullyQualifiedName~FavoritesTests"`. The 11 tests cover: signed out refused, add (normalized and repeatable), invalid input, only public items, members cannot see or remove each other's favorites, type filter, navbar resolution with ended and draft events left out, items that stop being public disappear, and the 500 cap. The full suite is 1071 tests.
- Lint and build: `npx eslint <files>` and `npx next build`.

## 6. API used by the pages

| Endpoint | Used for |
|---|---|
| `GET /api/favorites` | Loading the member's saved items once per page load (the stars). |
| `POST /api/favorites` | Saving a favorite. |
| `DELETE /api/favorites/{type}/{id}` | Removing a favorite. |
| `GET /api/favorites/seed-navbar` | The left navbar list. |

## 7. Known limits

- The navbar shows at most 20 items per group; older ones stay saved.
- Cards without a numeric id (for example an artist object that only has a path) show no star.
- Other favorite types (vendors, blogs, news) are not supported.
- `components/artist/ArtistEventsSection.js` is unused placeholder code (the artist page uses the real event list); it was left alone.
- Favorites are private: there is no public "favorites" page or sharing.
- The Next build prints "Error fetching users: Failed to parse URL" during static generation; this is existing and unrelated.

## 8. Deployment notes

- Run `sql_scripts/447_user_favorites.sql` on the target database **before** deploying the API. Run `448_drop_unused_linker_user_favorites.sql` after the API that no longer maps the old table is live (it only drops an empty table and is safe to run at any time). The `_remove` script is for local use only.
- Deploy the API first (or together). A website without the API shows hollow stars and the message "Could not load your favorites right now..." in the panel, and nothing else breaks.
- `api/Linker_UserFavorite` disappears with the API deployment; nothing in the website used it.
- No new packages were added, so `npm audit` and `dotnet list package --vulnerable` are not required for this feature.

## 9. Troubleshooting

| Symptom | Likely cause |
|---|---|
| Every star stays hollow after a reload | The API does not have the table (script 447 not run) or the member is not signed in. Check the network tab for `/api/favorites`. |
| A star flips back with a red message | The API refused it: not public (404), over the limit (409) or the API is down. |
| Navbar says "Could not load your favorites right now" | `GET /api/favorites/seed-navbar` failed. Check the API log and that script 447 was run. |
| A saved event is missing from the navbar | It has ended (by design) or is no longer published. |
| A saved artist or listing is missing from the navbar | It is unpublished or moderation-blocked. It returns when public again. |
| No star on a card | The card has no numeric id, or it is a preview of an unpublished venue. |
| Clicking a calendar star opens the event | The click hit the title. The star is the small button after it. |
