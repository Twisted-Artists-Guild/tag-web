# Favorites

GitHub feature #142 (stories #521 to #525). Members save artists, listings, venues and events with a star, and see them in the left
navbar. This page describes everything built and how to test each part by hand. The API side (endpoints, rules, database) is in the
`tag-api` repo: `docs/favorites-api.md`.

## 0. Summary

| Story | What it adds |
|---|---|
| #521 | `UserFavorites` table (script 447) and `api/favorites` (add, remove, list, `seed-navbar`). |
| #522 | The star on artist and listing cards, with one shared favorites list per page. |
| #523 | The star on venue cards and pages and on event cards and pages. |
| #524 | The real "Your favorites" list in the left navbar (the demo data is gone). |
| #525 | This guide. |

| Who | Can |
|---|---|
| Signed-out visitor | See stars (all hollow). Clicking one goes to sign-in. |
| Signed-in member | Save and remove their own favorites, and see them in the navbar. |
| Anyone else | Cannot read or change another member's favorites (the API uses the sign-in, never an id from the page). |

## 1. How it works

- A **star** button sits on artist and listing cards (header, next to the date and the report flag), on venue cards and the venue page, and on event cards and the event page. Hollow = not saved, filled = saved.
- All stars on a page share one list that is loaded **once** when the member is signed in (`GET /api/favorites`), not once per card.
- Clicking a star changes it **at once** (optimistic). If the API refuses, the star goes back and a short red message appears next to it for five seconds.
- A signed-out member who clicks a star is sent to sign-in and brought back to the same page.
- Signing out hides all saved stars.
- The **left navbar** (browse panel, "Your favorites") shows the member's real favorites, grouped **Artists, Art listings, Venues, Events**, newest first (up to 20 per group). It loads when the member is signed in and reloads each time a star is changed anywhere on the page. Events that have ended and items that are no longer public are left out (they stay saved).

## 2. Before you test

1. Run `sql_scripts/447_user_favorites.sql` (in `tag-api`) on your local database and restart the API (story #521). Run it twice to see it is safe to repeat.
2. Have **two** signed-in users (for example in two browsers), at least one published artist with a published listing, one published venue and one upcoming published event. Pages to use: `/artists`, an artist's page (listing cards), `/venues`, `/venue/<slug>`, `/events`, `/events/<path>`.
3. Useful checks on the local database:
   - `SELECT "UserFavoriteID","UserID","TargetType","TargetID","FavoriteDate" FROM "UserFavorites" ORDER BY 1 DESC LIMIT 10;`
   - Clean up after testing: `DELETE FROM "UserFavorites" WHERE "UserID" = <your test user id>;`
4. API calls in the checks below are run from the browser developer console on a site page while signed in (the site sends your sign-in).

## 3. Test guide

### A. Save and remove
1. Signed in, find an **artist card**. In its header you see the star (tooltip "Add <name> to favorites").
2. Click it. Expected: it turns filled and yellow at once, the tooltip reads "Remove <name> from favorites".
3. Check the database: `SELECT "UserID","TargetType","TargetID" FROM "UserFavorites" ORDER BY 1 DESC LIMIT 3;` shows `Artist` with the artist's id and **your** user id.
4. Reload the page. Expected: the star is still filled (it persists).
5. Click it again. Expected: hollow again, and the row is gone from the table.
6. Repeat on a **listing card** (the full card and the small card). Expected: the same, with `TargetType` = `Listing`.

### B. The same item on several cards
1. Favorite a listing on a page that shows it twice (for example a list and a detail card). Expected: both stars fill at once.

### C. Signed out
1. Sign out and look at the cards. Expected: every star is hollow.
2. Click a star. Expected: you go to the sign-in page, and after signing in you return to the page. The item is **not** saved by that click.

### D. Errors
1. In the browser developer tools, set the network to **Offline**, then click a star. Expected: it fills, then goes back to hollow and a red message "Could not update your favorites. Please try again." appears for about five seconds. Nothing is saved.
2. Back online, click again. Expected: it saves.

### E. Accessibility
1. Press **Tab** to focus a star and **Enter** or **Space** to toggle it. Expected: it works, and a screen reader announces "Add <name> to favorites" and its pressed state.

### F. Venues and events (story #523)
1. Open `/venues`. Each venue card has a star at its top right. Click one. Expected: it fills, and `"UserFavorites"` gets a row with `TargetType` = `Venue` and that venue's id.
2. Open the venue's page (`/venue/<slug>`). Expected: its star, next to **All venues**, is already filled. Click it to remove: the row disappears, and going back to `/venues` shows the card star hollow.
3. Open `/events`. Each upcoming event card has a star next to the date. Click one. Expected: filled, and a row with `TargetType` = `Event`.
4. Open that event (**Details & tickets**). Expected: the star beside the title is filled. Toggle it and check the table again.
5. A venue that is not public (preview mode) shows **no** star. Try favoriting a draft event through the console (`POST /api/favorites` with its id): the API answers 404 (see the API doc).
6. Check that the stars of all four types keep their state after a reload, and that signed-out visitors get the sign-in redirect on every one of them (test C).

### G. The navbar list (story #524)
Open the left browse panel (the panel icon in the header, or the search button).
1. With **no favorites**, signed in. Expected: no "Your favorites" section, and the line "No favorites yet. Tap the star on an artist, listing, venue or event to save it here."
2. Favorite one artist, one listing, one venue and one upcoming event with the stars. Expected, with no reload: the "Your favorites" section appears with groups **Artists, Art listings, Venues, Events**, each showing the name (and picture or initials). The newest is first inside a group.
3. Click an entry. Expected: you go to that artist, listing, venue or event page.
4. Click the **x** on an entry. Expected: it disappears, the row is removed from `"UserFavorites"`, and that item's star on the page turns hollow. Un-starring an item on the page removes it from the panel the same way.
5. **Ended events:** in SQL set an event you saved to the past (`UPDATE "Events" SET "EndTime" = now() - interval '1 day' WHERE "EventID" = <id>;`), reload. Expected: it is gone from the panel, but `SELECT * FROM "UserFavorites"` still has it. Put the time back afterwards.
6. **No longer public:** unpublish a saved artist (or block it). Expected: it leaves the panel after reload and returns when it is public again.
7. **Reload and sign-in:** reload the page and sign out/in. Expected: the list is the same; signed out, the section is hidden.
8. **Another member:** sign in as a different user. Expected: you see only their own favorites.
9. **Failure:** with the API stopped (or network offline), reload. Expected: the panel still opens and shows "Could not load your favorites right now...", and the rest of the panel (search, featured listings) works.

### H. Privacy and API rules
Run these in the console as the signed-in test user (replace ids).
1. **Only your own favorites.** Favorite an artist as user A. As user B, `fetch('/api/favorites').then(r=>r.json())` does not contain it, and `fetch('/api/favorites/Artist/<id>',{method:'DELETE'}).then(r=>r.status)` returns 204 but user A's row is still in `"UserFavorites"`.
2. **No spoofing.** `fetch('/api/favorites?userId=<A id>')` still returns only the caller's list. There is no user id in any favorites call.
3. **Validation.** `POST /api/favorites` with `targetType:'Planet'` returns **400**; with an id that does not exist, an unpublished or blocked artist, or a draft event it returns **404**.
4. **Repeat safely.** Posting the same favorite twice returns 201 then 200 and leaves one row.
5. **Signed out.** `fetch('/api/favorites').then(r=>r.status)` returns **401**.
6. **Limit.** A member can save 500 favorites; the next one returns 409 with "You can save up to 500 favorites. Remove some to add more." (Test with SQL inserts of fake rows for your own test user and delete them afterwards.)

## 4. Code

| Path | What it is |
|---|---|
| `utils/favorites.js` (+ `.test.js`) | Pure helpers: keys, request builders, error messages, labels. |
| `components/favorites/FavoritesContext.js` | `FavoritesProvider` (mounted in `pages/_app.js`) and `useFavorites()`: the shared list, optimistic toggle, error, and a `version` counter that rises after each saved change (the navbar reloads on it). |
| `components/favorites/FavoriteButton.js` | The star. |
| `components/cards/UnifiedCard.js` | New props `favoriteTargetType` and `favoriteTargetId` show the star in the card header. Set by `card_artist.js`, `card_listing.js` and `card_listing_small.js`. |
| `components/venues/VenueCard.js`, `VenueProfile.js` | The venue star (card and page). |
| `components/events/EventDiscoveryList.js`, `pages/events/[path].js` | The event star (card and page). |
| `components/Sidebar-left.js` | The "Your favorites" section: loads `GET /api/favorites/seed-navbar`, reloads when `version` changes, removes through `toggleFavorite(type, id, false)`. |

Tests: `node --test utils/favorites.test.js` (8 tests: keys, requests, messages, navbar groups and link/image safety). The API tests are
`41_FavoritesTests.cs` in `tag-api` (`dotnet test -c Release --filter "FullyQualifiedName~FavoritesTests"`).

## 5. API used by the pages

| Endpoint | Used for |
|---|---|
| `GET /api/favorites` | Loading the member's saved items once per page load (the stars). |
| `POST /api/favorites` | Saving a favorite. |
| `DELETE /api/favorites/{type}/{id}` | Removing a favorite. |
| `GET /api/favorites/seed-navbar` | The left navbar list. |

## 6. Known limits

- The event calendar view and events shown inside other pages (for example an artist's page) have no star yet.
- The navbar shows at most 20 items per group; older ones stay saved.
- Cards without a numeric id (for example an artist object that only has a path) show no star.
- Other favorite types (vendors, blogs, news) are not supported.
- The older `Linker_UserFavorites` table and its `api/Linker_UserFavorite` controller are unused and unchanged; they should be removed or secured separately.
- The Next build prints "Error fetching users: Failed to parse URL" during static generation; this is existing and unrelated.

## 7. Deployment notes

- Run `sql_scripts/447_user_favorites.sql` on the target database **before** deploying the API. The `_remove` script is for local use only.
- Deploy the API first (or together). A website without the API shows hollow stars and the message "Could not load your favorites right now..." in the panel, and nothing else breaks.
- No new packages were added, so `npm audit` and `dotnet list package --vulnerable` are not required for this feature.

## 8. Troubleshooting

| Symptom | Likely cause |
|---|---|
| Every star stays hollow after a reload | The API does not have the table (script 447 not run) or the member is not signed in. Check the browser's network tab for `/api/favorites`. |
| A star flips back with a red message | The API refused it: not public (404), over the limit (409) or the API is down. |
| Navbar says "Could not load your favorites right now" | `GET /api/favorites/seed-navbar` failed. Check the API log and that script 447 was run. |
| A saved event is missing from the navbar | It has ended (by design) or is no longer published. |
| A saved artist or listing is missing from the navbar | It is unpublished or moderation-blocked. It returns when public again. |
| No star on a card | The card has no numeric id, or it is a preview of an unpublished venue. |
