# Friends

GitHub feature #265. Members send, accept and manage friend requests. The API side (endpoints, rules, database) is in the `tag-api`
repo: `docs/friends-api.md`.

This page grows story by story. It currently covers the Add friend button on profiles (story #532).

## 1. How it works

- Every public member profile (`/user/<username>`) shows a friend control under the name:

  | Relationship | What you see |
  |---|---|
  | No connection | **Add friend** |
  | You asked them | badge **Request sent** and **Cancel request** |
  | They asked you | badge **Wants to be your friend** and **Accept** / **Decline** |
  | Friends | badge **Friends** and **Remove friend** (asks to confirm) |
  | Your own profile | nothing |

- Clicks change the control **at once** (optimistic). If the API refuses, it goes back and a red message explains why.
- A signed-out visitor sees **Add friend**; clicking it sends them to sign-in and back to the profile.
- The profile page loads its member on the server through the backend address (`serverFetch`). Before this story that call used a relative URL and the page always answered "not found".

## 2. Before you test

1. Run `tag-api\sql_scripts\449_friendships.sql` on your **local** database (safe to run twice) and restart the API (story #531).
2. Profiles are only shown for **published** members, and no local member is published by default. Publish two test members (local database only):
   `UPDATE "Users" SET "IsPublished" = true WHERE "UserID" IN (<A id>, <B id>);`
3. Use two browsers (or profiles) signed in as A and B. Their profiles are `/user/<their username>`.
4. Useful check: `SELECT "FriendshipID","RequesterUserID","AddresseeUserID","Status" FROM "Friendships" ORDER BY 1 DESC;`
   Clean up afterwards: `DELETE FROM "Friendships" WHERE "RequesterUserID" IN (<A id>, <B id>) OR "AddresseeUserID" IN (<A id>, <B id>);`

## 3. Test guide

### A. Send, cancel and send again
1. As A open B's profile. Expected: **Add friend**.
2. Click it. Expected: at once, badge **Request sent** and **Cancel request**. The table has one row, requester A, addressee B, `Pending`.
3. Reload. Expected: the same state.
4. Click **Cancel request**. Expected: back to **Add friend**, and the row is gone.
5. Send again. Expected: it works (a cancelled request can be re-sent).

### B. Accept
1. With a pending request from A, open A's profile as B. Expected: badge **Wants to be your friend** and **Accept** / **Decline**.
2. Click **Accept**. Expected: badge **Friends** and **Remove friend**; the row is `Accepted`. Open B's profile as A: also **Friends**.

### C. Decline
1. Make a fresh request from A to B. As B click **Decline**. Expected: **Add friend**, the row is gone, and A's view of B's profile is **Add friend** again.

### D. Remove
1. As friends, click **Remove friend**. Expected: a confirmation ("Remove <name> from your friends?"). Cancel it: nothing changes. Confirm it: **Add friend**, row gone, for both members.
2. Either member can remove.

### E. Own profile and signed out
1. Open your own profile. Expected: no friend control.
2. Signed out, open a profile. Expected: **Add friend**. Click it: you are sent to sign-in and returned to the profile. Nothing was created.

### F. Errors
1. Set the network to **Offline** and click **Add friend**. Expected: it flips to **Request sent**, then back to **Add friend** with a red "Could not update your friends. Please try again."
2. Make A and B friends in the database or the API, then (without reloading B's page) click **Add friend** on a stale page. Expected: the API refuses ("You are already friends.") and the message shows.

### G. Profile that cannot be found
1. Open `/user/does-not-exist`. Expected: the not-found page. Open a profile of an unpublished member: also not found.

## 4. Code

| Path | What it is |
|---|---|
| `utils/friends.js` (+ `.test.js`) | Pure helpers: status URL, request builder (no caller id), optimistic status, which buttons to show, error messages. |
| `components/friends/FriendButton.js` | The control. Loads `GET /api/friends/status/{id}`, runs the actions. |
| `pages/user/[slug]/index.js` | Shows the control; loads the member with `serverFetch`. |

Tests: `node --test utils/friends.test.js`.

## 5. Known limits (so far)

- Only members with a published, non-hidden profile can be reached from a profile page.
- The Friends page, notifications, presence and the navbar list come in later stories (#533 to #536).
- The member directory (`/user`) still uses a relative server fetch and shows no members; it was not part of this story.
