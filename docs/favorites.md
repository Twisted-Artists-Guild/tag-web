# Favorites

GitHub feature #142. Members save artists, listings, venues and events with a star, and see them in the left navbar. The API side
(endpoints, rules, database) is in the `tag-api` repo: `docs/favorites-api.md`.

This page grows story by story. It currently covers the star on artist, listing, venue and event cards (stories #522 and #523).

## 1. How it works

- A **star** button sits on artist and listing cards (header, next to the date and the report flag), on venue cards and the venue page, and on event cards and the event page. Hollow = not saved, filled = saved.
- All stars on a page share one list that is loaded **once** when the member is signed in (`GET /api/favorites`), not once per card.
- Clicking a star changes it **at once** (optimistic). If the API refuses, the star goes back and a short red message appears next to it for five seconds.
- A signed-out member who clicks a star is sent to sign-in and brought back to the same page.
- Signing out hides all saved stars.

## 2. Before you test

1. Run `sql_scripts/447_user_favorites.sql` on your local database and restart the API (story #521).
2. Have one signed-in user and at least one published artist and one published listing. Open `/artists` and a page that shows listing cards
   (for example an artist's page, or `/art`).

## 3. Test guide (artist and listing cards)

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

## 4. Code

| Path | What it is |
|---|---|
| `utils/favorites.js` (+ `.test.js`) | Pure helpers: keys, request builders, error messages, labels. |
| `components/favorites/FavoritesContext.js` | `FavoritesProvider` (mounted in `pages/_app.js`) and `useFavorites()`: the shared list, optimistic toggle, error, and a `version` counter that rises after each saved change (the navbar will use it). |
| `components/favorites/FavoriteButton.js` | The star. |
| `components/cards/UnifiedCard.js` | New props `favoriteTargetType` and `favoriteTargetId` show the star in the card header. Set by `card_artist.js`, `card_listing.js` and `card_listing_small.js`. |
| `components/venues/VenueCard.js`, `VenueProfile.js` | The venue star (card and page). |
| `components/events/EventDiscoveryList.js`, `pages/events/[path].js` | The event star (card and page). |

Tests: `node --test utils/favorites.test.js`.

## 5. Known limits (so far)

- The navbar list comes in story #524.
- The event calendar view and events shown inside other pages (for example an artist's page) have no star yet.
- Cards without a numeric id (for example an artist object that only has a path) show no star.
