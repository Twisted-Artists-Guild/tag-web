# Friends

GitHub feature #265. Members send, accept and manage friend requests. The API side (endpoints, rules, database) is in the `tag-api`
repo: `docs/friends-api.md`.

This page grows story by story. It currently covers the Add friend button on profiles (#532), the Friends page (#533) and friend notifications (#534).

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
- The **Friends page** (`/portal/user/friends`, also **Friends** in the user portal navigation) has three lists, each showing 10 per page with **Previous page** / **Next page**: **Requests for you** (Accept / Decline), **Requests you sent** (Cancel request) and **Your friends** (Remove friend, with a confirmation). A badge on the heading shows how many requests are waiting. Every action reloads all three lists without a page reload, and shows a green confirmation or a red error. Names link to the member's profile.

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

### H. The Friends page (story #533)
1. Signed out, open `/portal/user/friends`. Expected: you are sent to sign-in and brought back after signing in.
2. As B (with a pending request from A) open the user portal and click **Friends** in the navigation. Expected: the heading shows a badge "1 new", **Requests for you** lists A (name, `@username`, **Accept**, **Decline**), the other two lists show their empty texts.
3. Click A's name. Expected: A's profile opens. Go back.
4. Click **Accept**. Expected: the green message "Friend request accepted.", A leaves **Requests for you**, appears under **Your friends**, and the badge disappears.
5. As A open **Friends**. Expected: B is under **Your friends**. Send a request from A to a third member C (their profile) and reload: C is under **Requests you sent** with **Cancel request**. Click it: "Friend request cancelled.", and the row is gone.
6. As B click **Remove friend** next to A, and Cancel the confirmation: nothing changes. Click again and confirm: "Friend removed.", the list is empty, and A's **Your friends** list is empty too after a reload.
7. **Decline:** send a new request A to B, then as B click **Decline**. Expected: "Friend request declined." and the request is gone from both members' lists.
8. **Paging:** add 12 test friendships for yourself in SQL (insert rows with `Status` = `Accepted` for 12 published test members, or reuse existing users) and open the page. Expected: **Your friends** shows 10, "Page 1 of 2", **Next page** shows the rest, and removing the last one on page 2 moves you back to page 1.
9. **Hidden or banned members** (`HideFromPublic` or `MembershipBanned` set) never appear in any list.
10. **Errors:** set the network to **Offline** and click an action: a red message appears and the lists are unchanged. With the API stopped, each list shows a red message and the page still renders.

### I. Notifications (story #534)
Use A and B in two browsers, both signed in, with the API restarted.
1. As A send a request to B (B's profile, **Add friend**). Expected within a few seconds, with no reload: B's header **bell** shows a new count. Open it: **New friend request** with the text "<A's name> sent you a friend request." and the label **Friends**. A sees nothing new.
2. Click the notice. Expected: you land on `/portal/user/friends`, and A is under **Requests for you**.
3. As B click **Accept**. Expected: A's bell shows **Friend request accepted** with "<B's name> accepted your friend request."; B gets no extra notice.
4. Check the database: `SELECT "UserID","Kind","Title","Body","Url" FROM "UserNotifications" WHERE "Kind" LIKE 'Friend%' ORDER BY 1 DESC;` shows one `FriendRequestReceived` row for B and one `FriendRequestAccepted` row for A, both with Url `/portal/user/friends`.
5. **No notice for Decline, Cancel or Remove:** repeat the flow with each; the notice count in the table does not change.
6. **Send again:** after a Cancel or Decline, A sends a new request. Expected: B gets a **new** notice (one per request, never two for the same request).
7. **Offline member:** sign B out, send a request from A, sign B in. Expected: the notice is waiting in the bell (it appears on the next page load).
8. **Names:** give A a preferred name containing `<b>` and a very long text. Expected: the notice shows plain text, short (cut at 80 characters), never bold.
9. **Hidden, banned or blocked senders:** set A's `HideFromPublic` to true and click **Add friend** as A. Expected: the red message "Your profile must be visible to send friend requests." and no row or notice is created. Undo the change afterwards.

## 4. Code

| Path | What it is |
|---|---|
| `utils/friends.js` (+ `.test.js`) | Pure helpers: status URL, request builder (no caller id), optimistic status, which buttons to show, error messages. |
| `components/friends/FriendButton.js` | The profile control. Loads `GET /api/friends/status/{id}`, runs the actions. |
| `components/friends/FriendList.js` | One paged list of the Friends page (friends, incoming or outgoing). |
| `pages/portal/user/friends/index.js` | The Friends page (signed-in members only, checked on the server). |
| `components/portal/UserContextNav.js` | The **Friends** navigation entry. |
| `pages/user/[slug]/index.js` | Shows the control; loads the member with `serverFetch`. |

Tests: `node --test utils/friends.test.js`.

## 5. Known limits (so far)

- Only members with a published, non-hidden profile can be reached from a profile page, and members with a hidden profile cannot send requests.
- Presence and the navbar list come in later stories (#535, #536).
- The member directory (`/user`) still uses a relative server fetch and shows no members; it was not part of this story.
