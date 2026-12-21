# Content reports and moderation

Users can report content and moderators review the reports (GitHub issue #248). This page describes everything the website does for this
feature and how to test it by hand. The API rules are in the `tag-api` repo: `docs/content-reports-api.md`.

## Summary of the feature

| Story | What it adds |
|---|---|
| #504 | The report API needs sign-in. Only moderators can read and handle reports. The reporter and moderator come from the sign-in, never from the request. |
| #505 | The moderator role can only be granted or removed on `/portal/staff/moderators`, with an audit trail. Profile editing can no longer set it. |
| #507 | When someone reports content, every moderator (except the reporter) gets a notification to go and review it. |
| #508 | When a report is resolved or dismissed, the person who reported it is told it was reviewed, and the other moderators are told it was handled. |
| #509 | Private user details, privacy settings and usernames can no longer be read or changed by naming someone else's id. The pages that load them send the sign-in token. |
| #506 | Deferred: an on-shift and off-shift toggle. There is no on-shift flag, so all moderators are notified. |

## Who can do what

| Who | What they can do |
|---|---|
| Any signed-in user | Report content with the flag button on listing, artist, venue, feed post and blog cards. The page they were on is saved with the report. They are told when it has been reviewed. |
| A moderator (user flagged Moderator) | Open `/portal/staff/moderation`, filter and read reports, add notes, take actions and change a report's status. Gets a notification for each new report and each handled one. |
| A moderator or admin | Grant and remove the moderator role on `/portal/staff/moderators`. |
| Anyone else | Cannot see reports or moderation tools. The moderation page says their account does not have moderator access. |

The browser never says *who* is reporting or *who* is moderating: the server takes both from the sign-in token. Moderation actions are
recorded against the moderator's own staff record, so a moderator needs an **active staff record** as well as the Moderator flag.

## End-to-end walkthrough

A quick pass through the whole feature. The detailed tests per story follow below.

You need: **Reporter** (ordinary user), **Moderator A** and **Moderator B** (Moderator flag and an active staff record), and **Other**
(ordinary user). Restart the API. No database script is needed.
1. **Report:** as Reporter, report a listing with the flag button. A confirmation appears.
2. **Moderators are told:** sign in as Moderator A and Moderator B. Each bell shows "New content report to review". Reporter and Other have nothing new.
3. **Review:** as Moderator A, click the notice and open the report on `/portal/staff/moderation`. Add a note, then **Dismiss** the report.
4. **Reporter is told:** sign in as Reporter. The bell shows "Your report was reviewed" with no moderator name, note or outcome.
5. **Moderators are told it was handled:** Moderator B's bell shows "Content report handled: A Listing report was dismissed". Moderator A, who did it, gets nothing new.
6. **No repeat:** changing the status again (for example Dismissed to Resolved) notifies nobody.
7. **Reopen:** set the report to Under review and then Resolved again. The reporter and Moderator B get new notices for this second hand-over.
8. **Access:** as Other, `/portal/staff/moderation` shows the no-access message and `fetch('/api/ContentReport').then(r=>r.status)` returns 404.
9. **Moderators screen:** as Moderator A, open `/portal/staff/moderators`, make Other a moderator, check Other can now open the moderation page and gets notices for new reports, then remove the role.

## Detailed tests: reporting and moderating (story #504)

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

## Handled-report notifications (story #508)

When a report moves from open to **Resolved** or **Dismissed**, whether through a moderation action or by changing its status:
- the person who reported it gets "Your report was reviewed". The text is the same for every outcome and never includes the moderator's
  name, their notes or what was decided. It links to their own portal, because the reported content may have been removed.
- every other moderator gets "Content report handled" saying a report of that type was resolved or dismissed, linking to the moderation portal.
- the moderator who did it gets nothing, and a moderator who made the report is only told that it was reviewed.

Only the move from open to finished counts. Notes, escalation, assigning someone, changing priority or repeating a final status tell nobody.
A report that is reopened and handled again notifies again. Failure to notify never stops the moderation change from being saved.

### Test: handled reports
Use the same accounts as above.
1. As **Reporter**, report something. As **Moderator A**, open it on `/portal/staff/moderation` and add a note with the text "secret note". Expected: no new notices (a note is not a hand-over).
2. As Moderator A, click **Dismiss**. Check the database:
   `SELECT "UserID","Kind","Title","Body","Url" FROM "UserNotifications" WHERE "Kind" IN ('ContentReportReviewed','ContentReportHandled') ORDER BY 1;`
   Expected: one `ContentReportReviewed` row for Reporter, one `ContentReportHandled` row for Moderator B, none for Moderator A, Other or banned moderators, and no "secret note" or moderator name in any text.
3. Sign in as Reporter: the bell shows "Your report was reviewed". As Moderator B: "Content report handled".
4. As Moderator A, set the same report to Resolved. Expected: no new notices (it was already finished).
5. Set it to Under review (nothing), then to Resolved again. Expected: a new pair of notices, because it was reopened and handled again.
6. As Moderator A, take **Escalate** or **Add Note** on another report. Expected: nothing is sent.
7. File a report **as Moderator A** and then dismiss it as Moderator B. Expected: Moderator A gets "Your report was reviewed" and not the "handled" one.

## Private user data and usernames (story #509)

Private user details, privacy settings and usernames used to trust a user id sent in the request, so anyone could read or change another
person's data by naming them (or a moderator). The server now always uses **who is signed in**:

- A person's private details and privacy settings can be read and changed by that person, a moderator, an admin or an active staff member. Everyone else is refused.
- A username can only be reserved on your own account, and renamed by you, a moderator or an admin.
- The lists of unpublished artists, listings and vendors are for moderators and admins.
- The pages that load this data on the server (portal home, profile, join and join/user) now send the sign-in token with their calls. The old `viewerUserId` and `moderatorUserId` parameters are gone from the website.

### Test: private data and usernames
You need **Me** (an ordinary user), **Other** (another ordinary user), **Moderator**, and a way to sign up a **new** account. Restart the API. No script is needed.
Use the browser developer console on a page of the site while signed in.
1. **Normal use still works.** As **Me**, open `/portal/user` (the portal home), `/portal/user/profile` and the header profile menu. Expected: your name, details and privacy settings load as before. Open `/join` and `/join/user`: you are not sent back to choose a username again.
2. **Private details cannot be spoofed.** As **Other**, run
   `fetch('/api/user-details/<Me id>/private?viewerUserId=<Me id>').then(r=>r.status)`. Expected: **403**. Try `viewerUserId=<Moderator id>`: still **403**. Same for `/api/user-details/by-username/<Me username>/private`.
   As **Me**: 200. As **Moderator**: 200. Signed out: 401.
3. **Privacy settings.** As **Other**: `fetch('/api/userprivacy/by-user/<Me id>').then(r=>r.status)` is 403, and `fetch('/api/userprivacy').then(r=>r.status)` (the list of everyone's settings) is 403. As Me, the first is 200. As Moderator, both are 200. In the join wizard, change a privacy setting as Me and save. Expected: it still saves.
4. **Usernames.** As **Other**, run
   `fetch('/api/user-details/<Me id>/update-username',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'hacked-name'})}).then(r=>r.status)`.
   Expected: **403**, and `SELECT "Username" FROM "Users" WHERE "UserID" = <Me id>;` is unchanged. As Me, renaming works (200); change it back afterwards.
   As **Other**, `fetch('/api/user-details/reserve-username',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'x-name',email:'<Me email>'})}).then(r=>r.status)` is **403**.
5. **Registering a new account still works.** Sign out and sign up with a brand-new email. When asked, choose a username on the join page. Expected: it is accepted, `SELECT "UserID","Username" FROM "Users" ORDER BY 1 DESC LIMIT 1;` shows the new user, and after reloading `/join` you are **not** asked to register again.
6. **Unpublished lists.** As **Other**, `fetch('/api/Artist/admin/unpublished').then(r=>r.status)` is 403, and so are `/api/Listing/admin/unpublished` and `/api/Vendor/admin/unpublished`, even with `?moderatorUserId=<Moderator id>`. As Moderator they return 200. Signed out they return 401.

### What was not changed
The API doc lists other endpoints that take a user id in the query string (private messages, feed posts and others). They are **not** part of this story and need their own.

## Code

- `utils/event-notifications.js`: labels the new kind "Moderation". The bell already shows any notification with its link.
- `utils/moderation-reports.js` (tests in `utils/moderation-reports.test.js`): builds the report request (site-path links only, no user id) and the error messages.
- `components/moderation/ReportButton.js`: the report button. `pages/portal/staff/moderation/index.js`: the moderation page.
- `utils/moderators.js` (tests in `utils/moderators.test.js`): moderator list helpers and messages. `pages/portal/staff/moderators/index.js`: the moderators screen.
- `pages/join/index.js`, `pages/join/user/index.js`, `pages/portal/user/index.js`, `pages/portal/user/profile/index.js`: load private user data on the server with the session token (`fetchJsonWithSession` in `utils/venue-form.js`).

## Deployment notes

- **Private user data (#509):** deploy the API and the website together. If the API is deployed first, the four server-side pages above (portal home, profile, join, join/user) would be refused until the website is updated, and an already registered user could be asked to register again.
- Those pages and the `/api` proxy read the plain session cookie. A session cookie that NextAuth splits into chunks (very large sessions) is not read by either, so such a session is not recognised by these pages or the API. This is an existing limitation; three existing tests in `utils/venue-form.test.js` already fail for it.
- Access to the report API is now limited to users flagged Moderator. Before deploying, run the two queries in the API doc to see who loses
  access (staff without the flag) and who cannot take actions (moderators without a staff record).
- Make sure at least one person is a moderator (or holds the admin role) before deploying, because the role can no longer be set from a profile.
  The new moderators screen can then grant it. A new database's first moderator is set in SQL.
- Existing "Moderator" staff role: granting uses the staff role named `Moderator`. If it is missing from `StaffRoles`, a staff record is not
  created and the screen shows the "No active staff record" badge.
