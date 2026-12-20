# Content reports and moderation

Users can report content and moderators review the reports (GitHub issue #248). This page describes what the website does and how to
test it by hand. The API rules are in the `tag-api` repo: `docs/content-reports-api.md`. It grows as the #248 stories are delivered.

## What it does so far (story #504)

| Who | What they can do |
|---|---|
| Any signed-in user | Report content with the flag button on listing, artist, venue, feed post and blog cards. The page they were on is saved with the report. |
| A moderator (user flagged Moderator) | Open `/portal/staff/moderation`, filter and read reports, add notes, take actions and change a report's status. |
| Anyone else | Cannot see reports or moderation tools. The moderation page says their account does not have moderator access. |

The browser never says *who* is reporting or *who* is moderating: the server takes both from the sign-in token. Moderation actions are
recorded against the moderator's own staff record, so a moderator needs an **active staff record** as well as the Moderator flag.

## How to test

You need three accounts: **Reporter** (an ordinary user), **Moderator** (Moderator flag set and an active staff record) and **Other**
(an ordinary user). Restart the API first. No database script is needed.

### 1. Report content
1. Sign in as **Reporter**, open any listing, and click the flag. Choose a label (or describe the problem) and send. Expected: a confirmation.
2. Check the database: `SELECT "ContentReportID","ReporterUserID","TargetType","TargetURL","Status" FROM "ContentReports" ORDER BY 1 DESC LIMIT 1;`
   Expected: the reporter is **your** user id, the status is `New`, and the link is a path such as `/artists/.../listings/...`.
3. Sign out and try to report. Expected: you are asked to sign in.

### 2. The reporter cannot be faked
1. Signed in as **Reporter**, open the browser developer console and run
   `fetch('/api/ContentReport?reporterUserId=999',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({targetType:'Listing',targetID:1,description:'test'})}).then(r=>r.status)`.
   Expected: 201, and the new row's `ReporterUserID` is **your** id, not 999.
2. Send the same request with `targetType:'Planet'`: 400. With `targetURL:'https://evil.example'`: 400. With a description over 2000 characters: 400.

### 3. Moderators see and handle reports
1. Sign in as **Moderator** and open `/portal/staff/moderation`. Expected: the reports list with filters.
2. Open a report, add an **Add Note** action. Expected: it appears in the history, with your name.
3. Check `SELECT "StaffID","ActionType" FROM "ModerationActions" ORDER BY 1 DESC LIMIT 1;` The `StaffID` is the staff record of **your** account.
4. Click **Dismiss**. Expected: the status becomes Dismissed. Change a status with the status buttons. Expected: it updates.
5. In the console as Moderator: `fetch('/api/ContentReport/<id>/status',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'Gone'})}).then(r=>r.status)` gives 400.

### 4. Non-moderators are locked out
1. Sign in as **Other** and open `/portal/staff/moderation`. Expected: the page shows "Your account does not have moderator access." and no reports.
2. In the console as **Other**: `fetch('/api/ContentReport').then(r=>r.status)` gives **404**, and the same for `/api/ContentReport/1`, `/api/ContentReport/by-target/Listing/1`.
   A `PATCH` to `/api/ContentReport/1/status` and a `POST` to `/api/ContentReport/action` also give 404, and nothing changes in the database.
3. Signed out, the same calls give 401.

### 5. A moderator without a staff record
1. Take a moderator who has no active row in `"Staffs"` (the API doc has the query to find them). As that user, add a note to a report.
2. Expected: the page shows "Your account has no active staff record..." and nothing is saved in `ModerationActions`.

## Moderators (story #505)

Moderators are managed on `/portal/staff/moderators` (in the staff menu). It lists the current moderators and lets you search for a member
and make them a moderator, or remove the role. This is the **only** way the role changes. The profile editing pages can no longer set it.

- Granting also gives the person an active staff record (moderation actions need one). A moderator without one shows a **No active staff record** badge.
- The last moderator cannot be removed.
- Every grant and removal is written to the audit log.
- The rest of the profile rules: you can edit only your own profile, ban and membership fields can only be changed by moderators or admins, and only you or a moderator can delete an account.

### Test: moderators screen
You need **Moderator** (flag plus staff record), **Ordinary** and **Other** accounts. Restart the API. No script is needed.
1. As **Moderator**, open `/portal/staff/moderators`. Expected: the current moderators are listed, each with **Remove role**.
2. Search for **Ordinary** by name or username (two letters minimum) and click **Make moderator**, then confirm. Expected: "Moderator role granted." and Ordinary appears in the list without a warning badge.
3. Check the database: `SELECT "Moderator" FROM "Users" WHERE "UserID" = <ordinary id>;` is true, `SELECT * FROM "Staffs" WHERE "UserID" = <ordinary id>;` has an active row with the Moderator staff role, and
   `SELECT "LogTimestamp","ShortText","LoggedData" FROM "Logs" WHERE "Tags" LIKE '%event=moderator%' ORDER BY 1 DESC;` shows the grant with your id and theirs.
4. Make Ordinary a moderator again. Expected: no error, and no second audit row.
5. Sign in as Ordinary: `/portal/staff/moderation` now works for them. Then, as Moderator, click **Remove role** on Ordinary and confirm. Expected: "Moderator role removed." and their access to moderation is gone.
6. Remove all moderators but one, then try to remove the last. Expected: "The last moderator cannot be removed. Make someone else a moderator first."
7. As **Other** (not a moderator), open `/portal/staff/moderators`: 404. In the console, `fetch('/api/moderators').then(r=>r.status)` returns 404, and `fetch('/api/moderators/<id>',{method:'PUT'}).then(r=>r.status)` returns 404. Signed out, they return 401.

### Test: nobody can make themselves a moderator
1. As **Ordinary**, open your profile edit page and save a change (for example the name). Expected: it saves.
2. In the console as Ordinary, run
   `fetch('/api/user-details/<your id>',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({userID:<your id>,emailOne:'<your email>',username:'<your username>',moderator:true,membershipBanned:false,boardValidated:true})}).then(r=>r.status)`.
   Expected: 204, but `SELECT "Moderator","BoardValidated" FROM "Users" WHERE "UserID" = <your id>;` is still false for both.
3. Try the same for **someone else's** id. Expected: 403 and nothing changes. `fetch('/api/user-details/<other id>',{method:'DELETE'})` also returns 403.
4. As **Moderator**, edit someone's ban fields with the same call (`membershipBanned:true,bannedReason:'test'`). Expected: 204 and the ban fields change, but `Moderator` never does.
5. Signed out, `fetch('/api/user-details',{method:'POST'...})` returns 401, and as Ordinary 403.

## Moderator notifications (story #507)

When someone reports content, **every moderator** (except the person who reported it, and banned members) gets a notification in the header
bell: "New content report to review". Clicking it opens `/portal/staff/moderation`. There is no on-shift setting, so all moderators are told.
A moderator who is signed in sees the bell update straight away; otherwise it appears the next time they load a page.

### Test: moderators are notified
You need **Reporter**, two moderators **Moderator A** and **Moderator B**, and **Other** (not a moderator). Restart the API. No script is needed.
1. As **Reporter**, report a listing with the flag button.
2. Check the database: `SELECT "UserID","Kind","Title","Body","Url","DedupeKey" FROM "UserNotifications" WHERE "Kind" = 'ContentReportNew' ORDER BY 1 DESC;`
   Expected: one row for Moderator A and one for Moderator B, none for Reporter or Other, with the Url `/portal/staff/moderation`.
3. Sign in as **Moderator A**. The bell shows a new item "New content report to review" with the text "New Listing report. Open the moderation portal to review it." Click it.
   Expected: you land on `/portal/staff/moderation`, and the item is marked read when you mark notifications read.
4. As **Other**, the bell has no such item. As **Reporter**, neither.
5. Report something **as Moderator A**. Expected: Moderator B gets a notice, Moderator A does not.
6. Report the same item twice as Reporter. Expected: each report notifies the moderators once, so each moderator ends up with two notices.
7. A banned moderator (membership banned) gets nothing.
8. With a moderator signed in on another browser, file a report. Expected: their bell updates without reloading.

## Code

- `utils/event-notifications.js`: labels the new kind "Moderation". The bell already shows any notification with its link.
- `utils/moderation-reports.js` (tests in `utils/moderation-reports.test.js`): builds the report request (site-path links only, no user id) and the error messages.
- `components/moderation/ReportButton.js`: the report button. `pages/portal/staff/moderation/index.js`: the moderation page.
- `utils/moderators.js` (tests in `utils/moderators.test.js`): moderator list helpers and messages. `pages/portal/staff/moderators/index.js`: the moderators screen.

## Gaps that are not fixed yet

The private user details endpoints still trust a user id in the query string, and the username reserve and update endpoints have no
authorization. See the API doc. They need their own story.

## Deployment notes

- Access to the report API is now limited to users flagged Moderator. Before deploying, run the two queries in the API doc to see who loses
  access (staff without the flag) and who cannot take actions (moderators without a staff record).
- Make sure at least one person is a moderator (or holds the admin role) before deploying, because the role can no longer be set from a profile.
  The new moderators screen can then grant it. A new database's first moderator is set in SQL.
- Existing "Moderator" staff role: granting uses the staff role named `Moderator`. If it is missing from `StaffRoles`, a staff record is not
  created and the screen shows the "No active staff record" badge.
