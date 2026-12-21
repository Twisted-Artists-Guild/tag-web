# Content reports and moderation

GitHub feature #248 (stories #504, #505, #507, #508 and #509). This page describes everything the website does for reporting content and
moderating it, and how to test each part by hand. The API side (endpoints, rules, audit, notifications) is in the `tag-api` repo:
`docs/content-reports-api.md`.

## 1. What this feature is

Any signed-in user can **report** content they think is wrong. **Moderators** review the reports and take action. The feature makes that
safe and visible:

- only moderators can see and handle reports, and the server decides who is reporting or moderating (never the browser);
- the moderator role can only be handed out on one screen, with an audit trail;
- moderators are **notified** of new reports, and the person who reported is told when it was reviewed;
- private user data (details, privacy settings, usernames) can no longer be read or changed by naming someone else's id.

| Term | Meaning |
|---|---|
| Report | One complaint about one item (a listing, artist, venue, feed post, blog and so on), with optional labels and a short description. Status: New, UnderReview, Resolved or Dismissed. |
| Moderator | A user with the `Moderator` flag in the API (`Users.Moderator`). This is the flag the API checks. |
| Staff record | A row in `Staffs` for the user. Every moderation action is recorded against the moderator's own staff record, so a moderator needs an **active** one to take actions. |
| Hand-over | A report moving from open (New or UnderReview) to finished (Resolved or Dismissed). Notifications are sent on hand-over. |
| Notification | A message in the header bell. Moderation notices use the same bell as event notifications. |

### Three separate "staff" systems, and what each one controls

This is the most confusing part, so keep it in mind when testing:

| System | Where it lives | What it controls |
|---|---|---|
| **Moderator flag** | API database, `Users.Moderator` | Whether the API lets someone read or handle reports, manage moderators, and read private user data. **The only thing the API checks for moderation.** |
| **Web roles** | NextAuth tables `roles` and `user_roles` (`admin`, `staff`, `artist`, ...) | Which **website pages and menu items** appear: staff pages need `staff` or `admin`; the "Moderator Dashboard" menu item needs `moderator` or `admin`. The `admin` role is also sent to the API and counts as a moderator there. |
| **Staff record** | API database, `Staffs` | Who a moderation action is attributed to. Needed to take actions, not to read reports. |

Granting the moderator role on the Moderators screen sets the **flag** and makes sure there is a **staff record**. It does **not** add web
roles. See section 9.

## 2. What was built

| Story | Area | What it does |
|---|---|---|
| #504 | Report API | Needs sign-in. Only moderators can list, read, update or act on reports. Reporter and moderator come from the sign-in. Input is validated. |
| #505 | Moderator role | Granted and removed only on `/portal/staff/moderators` (audited, protects the last moderator). Profile editing, deleting, user creation and staff-record changes are locked down. |
| #507 | Notifications | Every moderator (except the reporter) gets "New content report to review" when a report is filed. |
| #508 | Notifications | When a report is resolved or dismissed, the reporter gets "Your report was reviewed" and the other moderators get "Content report handled". |
| #509 | Private user data | Private details, privacy settings, usernames and the unpublished lists use the signed-in user, not an id in the request. Server pages send the token. |
| #506 | (deferred) | An on-shift and off-shift toggle was dropped: there is no on-shift flag, so all moderators are notified. |

## 3. Who can do what

| Action | Any signed-in user | Moderator | Admin (web role) | Active staff, not a moderator | Signed out |
|---|---|---|---|---|---|
| File a report | Yes | Yes | Yes | Yes | No (asked to sign in) |
| List, read, update or act on reports | No (404) | Yes | Yes | No (404) | 401 |
| Open the moderation page | Opens, but shows no access | Yes | Yes | Shows no access | Sign-in page |
| Grant or remove the moderator role | No (404) | Yes | Yes | No (404) | 401 |
| Receive moderator notifications | No | Yes (not for own reports) | Only if flagged Moderator | No | No |
| Receive "Your report was reviewed" | Yes, if they reported | Yes, if they reported | Yes, if they reported | Yes, if they reported | No |
| Read someone's private details or privacy settings | Own only | Anyone | Anyone | Anyone (while active) | 401 |
| Rename a user | Own only | Anyone | Anyone | Own only | 401 |
| Create or delete staff records | No (404) | Yes | Yes | No (404) | 401 |

Anyone refused gets **404** on the moderation endpoints (so their existence is not revealed) and **403** on the user-data endpoints.

## 4. Before you test

1. **Restart the API.** No database script is needed for any of this feature.
2. **Accounts.** You need five signed-in users. Examples from a typical local database are in brackets; use whatever you have.

   | Name in this guide | What it must have |
   |---|---|
   | **Reporter** | An ordinary user. |
   | **Moderator A** | `Users.Moderator` set, an **active** `Staffs` record, and the web role `staff` (so the staff pages open). |
   | **Moderator B** | The same as Moderator A. |
   | **Other** | An ordinary user, not a moderator, no staff record. |
   | **Staff only** | An active `Staffs` record and the web role `staff`, but `Users.Moderator` **not** set. |

3. **Making a moderator by SQL** (local database only; never run this against a shared or production database without approval). Replace `<id>`:

   ```sql
   UPDATE "Users" SET "Moderator" = true WHERE "UserID" = <id>;
   INSERT INTO "Staffs" ("UserID","StaffRoleID","Active","Note","StartDate")
     SELECT <id>, "StaffRoleID", true, '', now() FROM "StaffRoles" WHERE "RoleName" = 'Moderator'
     AND NOT EXISTS (SELECT 1 FROM "Staffs" WHERE "UserID" = <id> AND "Active");
   INSERT INTO user_roles (user_id, role_id) SELECT <id>, id FROM roles WHERE name = 'staff'
     AND NOT EXISTS (SELECT 1 FROM user_roles WHERE user_id = <id> AND role_id = roles.id);
   ```
   Once one moderator exists you can make the others on the Moderators screen (test E) and only add the `staff` web role by SQL.
4. **Ways to open the moderation page:** go to `/portal/staff/moderation`; or use **Moderator Dashboard** in the account menu (only shown to users with the web role `moderator` or `admin`); or click a moderation notice in the bell; or use **Open moderation** on a page's management panel.
5. **Useful checks** (run on the local database):
   - Reports: `SELECT "ContentReportID","ReporterUserID","TargetType","TargetURL","Status","Priority" FROM "ContentReports" ORDER BY 1 DESC LIMIT 5;`
   - Actions: `SELECT "ModerationActionID","ContentReportID","StaffID","ActionType","Note" FROM "ModerationActions" ORDER BY 1 DESC LIMIT 5;`
   - Notifications: `SELECT "UserID","Kind","Title","Body","Url","ReadAt" FROM "UserNotifications" WHERE "Kind" LIKE 'ContentReport%' ORDER BY 1 DESC;`
   - Audit log of role changes: `SELECT "LogTimestamp","ShortText","LoggedData" FROM "Logs" WHERE "Tags" LIKE '%event=moderator%' ORDER BY "LogTimestamp" DESC;`
6. **Running console calls.** Several tests call the API from the browser's developer console on a page of the site while signed in. The website sends your sign-in with the call.

## 5. Test guide

Do the sections in order; later ones reuse what earlier ones create. Each lists the steps and what you should see.

### A. Report content (the reporter's view)
1. Sign in as **Reporter** and open any listing, artist, venue, feed post or blog card. A small **flag** button (tooltip "Report this content") is on the card; on a venue page it reads **Report**.
2. Click it. Expected: a **Report Content** window opens that asks "What is wrong with this listing? Select all that apply." with groups of label chips and a **Tell us more (optional)** box (500 characters).
3. Click **Submit Report** with nothing chosen. Expected: "Please select at least one label or describe the issue."
4. Choose one or two labels, type a short description and click **Submit Report**. Expected: a **Report Submitted** screen: "Thank you. Our moderation team will review this content." Click **Done**.
5. Check the database (section 4). Expected: a new row with `ReporterUserID` = **your** user id, `Status` = `New`, `Priority` = 1, and `TargetURL` a site path such as `/artists/.../listings/...`.
6. Sign out and click the flag again. Expected: you are taken to the sign-in page and brought back afterwards.
7. Report a second item of a different kind (for example a venue). Expected: it saves with that `TargetType`.

### B. The report cannot be faked and bad input is refused
Signed in as **Reporter**, in the developer console:
1. `fetch('/api/ContentReport?reporterUserId=999',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({targetType:'Listing',targetID:1,description:'test'})}).then(r=>r.status)`
   Expected: **201**, and the new row's `ReporterUserID` is **your** id, not 999.
2. Repeat with `targetType:'Planet'`. Expected: **400**. With `targetURL:'https://evil.example'`: **400**. With a description of 2001 characters: **400**.
3. Repeat with `targetType:'listing'` (lower case). Expected: 201, saved as `Listing`.
4. Signed out, repeat step 1. Expected: **401**.

### C. The moderation dashboard (the moderator's view)
Sign in as **Moderator A** and open `/portal/staff/moderation`.
1. Expected: **Moderation Dashboard** with a badge "N Total Reports", three filters (**All Statuses**, **All Types**, **All Priorities**), a table (ID, Type, Labels, Status, Priority, Date) and on the right "Select a report to view details".
2. Use each filter. Expected: the table and count change; with no match it says "No reports found". More than 25 reports show **Previous page** and **Next page** with "Page x of y".
3. Click the report from test A. Expected: a panel shows **Report #id**, its status badge, **Type**, **Reporter** (a name, or "User #id"), **Date**, **URL** link, **Labels**, **Description** (or "No description provided"), **Change Status**, **Take Action** and **Action History**.
4. Under **Change Status** click **UnderReview**. Expected: the badge and table update. Click **New** to put it back.
5. Type "first look" in **Action note (optional)** and click **Add Note**. Expected: a blue message "Internal note added." and the **Action History** shows **Note**, "by <your name>" and the text. The status does not change.
6. Check the database: the new `ModerationActions` row has `StaffID` = the staff record of **your** account, and `ActionType` = `Note`.
7. Click **Escalate**. Expected: "Report escalated to Critical priority.", the status becomes UnderReview and the priority badge **Critical**.
8. Use test data only for the next actions, because they change real content. On a report about a **test** listing:
   - **Block Content** hides the item from the public and sets the report to Resolved ("... blocked.").
   - **Remove Post** does the same ("... removed (moderation blocked).").
   - **Suspend User** (optionally with metadata such as `{"durationDays": 7}`) suspends the content's owner and resolves the report.
   - **Change Tags** (with metadata such as `{"addTagIds": [1]}`) changes the item's tags and resolves the report.
   - **Dismiss** sets the report to Dismissed ("Report dismissed.").
   Each result message appears under the buttons and a row is added to **Action History**.
9. Try an invalid status in the console: `fetch('/api/ContentReport/<id>/status',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'Gone'})}).then(r=>r.status)` returns **400**. A priority of 9 also returns 400.

### D. Non-moderators are locked out
1. As **Other**, open `/portal/staff/moderation`. Expected: the page loads but shows a red message "Your account does not have moderator access." and no reports.
2. In the console as **Other**, each of these returns **404**: `fetch('/api/ContentReport')`, `fetch('/api/ContentReport/1')`, `fetch('/api/ContentReport/by-target/Listing/1')`, a `PATCH` to `/api/ContentReport/1/status` and a `POST` to `/api/ContentReport/action`. Nothing changes in the database.
3. The same calls signed out return **401**.
4. As **Staff only** (staff record and web role, but no Moderator flag), repeat step 1. Expected: the same "does not have moderator access" message.
5. **A moderator with no staff record:** take a moderator who has no active `Staffs` row (query in section 4, or the one in the API doc) and click **Add Note**. Expected: the message "Your account has no active staff record, so moderation actions cannot be attributed to you. Ask an administrator to add one." and nothing is saved in `ModerationActions`. They can still read reports.

### E. Granting and removing the moderator role (the Moderators screen)
Sign in as **Moderator A** (who also needs the web role `staff` for this page).
1. Open the staff menu (`/portal/staff`) and click **Moderators**, or go to `/portal/staff/moderators`. Expected: **Moderators** with **Current moderators** (each with **Remove role**) and **Make someone a moderator**.
2. Under **Make someone a moderator** type one letter and click **Search**. Expected: "Type at least two letters."
3. Search for **Other** by name, username or email. Expected: matches with a **Make moderator** button (a person who is already a moderator shows **Already a moderator**).
4. Click **Make moderator** and confirm. Expected: "Moderator role granted." and Other appears under **Current moderators** with no warning badge.
5. Check the database: `"Users"."Moderator"` is true for Other; `SELECT * FROM "Staffs" WHERE "UserID" = <Other id>;` has an **active** row with the Moderator staff role; and the audit query in section 4 shows one **Moderator role granted** row naming you and Other.
6. Click **Make moderator** for Other again. Expected: no error and **no second** audit row.
7. Give Other the web role `staff` (SQL in section 4). Sign in as Other: the moderation page now works for them.
8. As Moderator A, click **Remove role** next to Other and confirm. Expected: "Moderator role removed." Other loses moderation access (reports show the no-access message). The audit log shows a **Moderator role revoked** row. Their staff record is left as it was.
9. Remove roles until one moderator is left, then try to remove the last. Expected: "The last moderator cannot be removed. Make someone else a moderator first."
10. A moderator with no staff record shows a yellow **No active staff record** badge in the list.
11. As **Other** (not a moderator), open `/portal/staff/moderators`: a 404 page (the staff pages need a staff or admin web role). In the console, `fetch('/api/moderators').then(r=>r.status)` returns **404**, and `fetch('/api/moderators/<id>',{method:'PUT'}).then(r=>r.status)` **404**. Signed out both return **401**.

### F. Nobody can make themselves a moderator
Signed in as **Other** (not a moderator), in the console. Replace `<id>`, `<email>` and `<username>` with your own:
1. Edit your own profile on the website and save a normal change. Expected: it saves.
2. Run `fetch('/api/user-details/<id>',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({userID:<id>,emailOne:'<email>',username:'<username>',moderator:true,boardValidated:true,membershipBanned:false})}).then(r=>r.status)`.
   Expected: **204**, but `SELECT "Moderator","BoardValidated" FROM "Users" WHERE "UserID" = <id>;` is still false for both. Those fields are ignored for non-moderators.
3. Run the same call with **someone else's** id. Expected: **403** and nothing changes. `fetch('/api/user-details/<other id>',{method:'DELETE'}).then(r=>r.status)` also returns **403**.
4. As **Moderator A**, repeat step 2 for another user with `membershipBanned:true,bannedReason:'test'`. Expected: 204 and the ban fields change, but the `Moderator` flag **never** changes through this endpoint, even for a moderator.
5. `fetch('/api/user-details',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({emailOne:'x@example.com',username:'x',moderator:true})}).then(r=>r.status)` returns **401** signed out and **403** as Other. As a moderator it creates the user but always with `Moderator = false`.
6. As **Other**: `fetch('/api/Staff',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userID:<id>,staffRoleID:1,active:true,note:'x'})}).then(r=>r.status)` returns **404** (and the same for `PUT` and `DELETE`). `fetch('/api/Staff').then(r=>r.status)` still returns 200, because the staff list is public.

### G. Moderators are notified of a new report
Sign in as **Moderator A** and **Moderator B** in two browsers (or profiles), and keep both open on any page.
1. As **Reporter**, report a listing (test A). 
2. Expected within a few seconds, with no reload: the **bell** in the header of Moderator A and Moderator B shows a new count (its label reads "Notifications, 1 new"). Reporter and Other see nothing new.
3. Check the database (section 4). Expected: one `ContentReportNew` row for Moderator A and one for Moderator B, none for Reporter, Other or Staff only. Title "New content report to review", Body "New Listing report. Open the moderation portal to review it.", Url `/portal/staff/moderation`.
4. As Moderator A, click the bell. Expected: a **Notifications** panel with the item (title, text, "x ago"). Opening the bell marks everything as read, so the count clears. Click the item: you land on `/portal/staff/moderation`.
5. As **Moderator A**, report something yourself. Expected: Moderator B is notified and Moderator A is **not**.
6. File two reports about the same item as Reporter. Expected: each report notifies each moderator once, so two notices each.
7. A moderator whose membership is banned (`"MembershipBanned" = true`) gets nothing.
8. Sign out Moderator B's browser, file a report, then sign in as Moderator B. Expected: the notice is waiting in the bell (it appears on the next page load).

### H. The reporter and moderators are told when a report is handled
Use the report from test G.
1. As Moderator A, add a note containing the words "secret note". Expected: **no** new notices (a note is not a hand-over). The same for **Escalate**, assigning, and priority changes.
2. As Moderator A, click **Dismiss**. Check the database. Expected: one `ContentReportReviewed` row for **Reporter**, one `ContentReportHandled` row for **Moderator B**, none for Moderator A, Other, Staff only or banned moderators, and **no** "secret note", moderator name or report text in any title or body.
3. Sign in as Reporter and open the bell. Expected: **Your report was reviewed** - "Thank you for helping keep TAG safe. A moderator has reviewed your report." Clicking it opens `/portal/user`. It says nothing about the outcome.
4. As Moderator B: **Content report handled** - "A Listing report was dismissed. See the moderation portal for details." Clicking opens the moderation page. Moderator A gets nothing new.
5. As Moderator A, change the status of the same report from Dismissed to **Resolved**. Expected: nothing new (it was already finished).
6. Set it to **UnderReview** (nothing), then to **Resolved**. Expected: a new pair of notices, because it was reopened and handled again.
7. File a report as **Moderator A** and dismiss it as **Moderator B**. Expected: Moderator A gets "Your report was reviewed" and not the "handled" one; Moderator B gets nothing for their own action.
8. Use a status change instead of an action: set a new report to **Resolved** with the status buttons. Expected: the same notices as with an action.

### I. Private user data and usernames
You need **Me** (an ordinary user), **Other** and **Moderator A**. In the console on a site page.
1. **Normal use still works.** As Me, open `/portal/user` (portal home), `/portal/user/profile` and the account menu in the header. Expected: your name, details and privacy settings load as before. Open `/join` and `/join/user`: you are **not** asked to choose a username again.
2. **Private details cannot be spoofed.** As **Other**: `fetch('/api/user-details/<Me id>/private?viewerUserId=<Me id>').then(r=>r.status)` returns **403**; with `viewerUserId=<Moderator A id>` it still returns **403**; the same for `/api/user-details/by-username/<Me username>/private`. As Me and as Moderator A it returns 200. Signed out: 401.
3. **Privacy settings.** As Other: `fetch('/api/userprivacy/by-user/<Me id>').then(r=>r.status)` is **403**, and `fetch('/api/userprivacy').then(r=>r.status)` (everyone's settings) is **403**. As Me the first returns 200; as Moderator A both return 200. In the join wizard, change a privacy setting as Me and save. Expected: it still saves.
4. **Usernames.** As Other: `fetch('/api/user-details/<Me id>/update-username',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'hacked-name'})}).then(r=>r.status)` returns **403**, and `SELECT "Username" FROM "Users" WHERE "UserID" = <Me id>;` is unchanged. As Me, renaming works (200); change it back afterwards.
   As Other, `fetch('/api/user-details/reserve-username',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'x-name',email:'<Me email>'})}).then(r=>r.status)` returns **403**.
5. **Registering a new account still works.** Sign out and sign up with a brand-new email. When asked, choose a username on the join page. Expected: it is accepted, `SELECT "UserID","Username" FROM "Users" ORDER BY 1 DESC LIMIT 1;` shows the new user, and after reloading `/join` you are **not** asked to register again.
6. **Unpublished lists.** As Other: `fetch('/api/Artist/admin/unpublished').then(r=>r.status)` returns **403**, and so do `/api/Listing/admin/unpublished` and `/api/Vendor/admin/unpublished`, even with `?moderatorUserId=<Moderator A id>`. As Moderator A they return 200. Signed out: 401. `GET /api/user-details/admin/unpublished` follows the same rule.

## 6. Pages and components

| Path | What it is |
|---|---|
| `components/moderation/ReportButton.js` | The flag button and the report window, used on listing, artist, venue, feed post and blog cards. |
| `pages/portal/staff/moderation/index.js` | The Moderation Dashboard. Explains refusals. |
| `pages/portal/staff/moderators/index.js` | The Moderators screen (list, search, make, remove). |
| `components/portal/StaffContextNav.js` | Staff menu; has a **Moderators** entry. |
| `components/Header/Header.js`, `NotificationsDropdown.js`, `notification-items.js`, `event-header-items.js` | The bell and its panel. Moderation notices are shown like event notices. |
| `utils/moderation-reports.js` | Builds the report request (site-path links only, no user id) and the refusal messages. |
| `utils/moderators.js` | Moderator list helpers and messages. |
| `utils/event-notifications.js` | Reads notifications; labels the new kinds "Moderation" and "Report update". |
| `pages/join/index.js`, `pages/join/user/index.js`, `pages/portal/user/index.js`, `pages/portal/user/profile/index.js` | Load private user data on the server with the session token (`fetchJsonWithSession` in `utils/venue-form.js`). |

## 7. API used by the pages

All need sign-in and the caller always comes from the token. Details and rules are in the `tag-api` doc.

| Endpoint | Used for |
|---|---|
| `POST /api/ContentReport` | Filing a report. |
| `GET /api/ContentReport`, `PATCH /api/ContentReport/{id}/status`, `POST /api/ContentReport/action` | The Moderation Dashboard. |
| `GET /api/moderators`, `PUT` and `DELETE /api/moderators/{userId}` | The Moderators screen. |
| `GET /api/search/user?q=` | Searching for people on the Moderators screen. |
| `GET /api/notifications`, `POST /api/notifications/read-all` | The bell. |
| `GET /api/user-details/{id}/private` and by-username, `GET/PUT/POST/DELETE /api/userprivacy...`, username endpoints | Profile, join and portal pages. |

## 8. Notifications reference

| Kind | Sent when | To | Title | Link |
|---|---|---|---|---|
| `ContentReportNew` | A report is filed | Every moderator, except the reporter and banned moderators | New content report to review | `/portal/staff/moderation` |
| `ContentReportReviewed` | A report goes from open to Resolved or Dismissed | The person who reported (unless they did the handling, or no longer exist) | Your report was reviewed | `/portal/user` |
| `ContentReportHandled` | The same hand-over | Every other moderator (not the one who did it, the reporter, or banned moderators) | Content report handled | `/portal/staff/moderation` |

Only the hand-over counts: notes, escalation, assigning, priority changes and repeating a final status send nothing. Failure to send never
blocks the report or the moderation action. One notice is sent per report, so many reports mean many notices.

## 8a. Automated tests

- Web: `node --test utils/moderation-reports.test.js utils/moderators.test.js utils/event-notifications.test.js components/Header/event-header-items.test.js`
  (3 older tests about session cookie chunking in `utils/venue-form.test.js` fail on main and are unrelated).
- Lint and build: `npx eslint <files>` and `npx next build`.
- API (in `tag-api`): `cd tag-web-api\tag-web-api\tests; dotnet test -c Release --filter "FullyQualifiedName~ContentReport|FullyQualifiedName~ModeratorElevation|FullyQualifiedName~PrivateUserData"`.
  Files: `36_ContentReportSecurityTests.cs`, `37_ModeratorElevationTests.cs`, `38_ContentReportNotificationTests.cs`, `39_ContentReportResolutionNotificationTests.cs`, `40_PrivateUserDataSecurityTests.cs`.

## 9. Known limits and not built

- **No on-shift toggle (#506).** All moderators are notified of everything.
- **Two role systems.** The API trusts `Users.Moderator`; the website's menu and staff pages use web roles. Granting the role on the Moderators screen does **not** add web roles, so a new moderator can open `/portal/staff/moderation` directly (or from a notice) but may not see the **Moderator Dashboard** menu item, and needs the web role `staff` to open `/portal/staff/moderators`. The menu item is shown for the web role `moderator` or `admin`, and a `moderator` role does not exist in the local `roles` table.
- **No spam limit.** A user can file any number of reports, and each one notifies every moderator.
- **The target is not checked.** A report can name an item that does not exist.
- **One notice per report**, with no grouping into "N new reports".
- **The reporter is not told the outcome**, only that it was reviewed.
- **Other endpoints that take a user id in the request** (private messages, feed, comments, impressions) are not fixed. They are tracked as #516 and #517. The header bell's summaries for reactions, comments and messages still pass a `userId`.
- **Session cookies that NextAuth splits into chunks** are not read by the `/api` proxy or the server pages (existing limitation).
- **Staff list** (`GET /api/Staff`) stays public.

## 10. Deployment notes

- **Before deploying the API**, run the two queries in the API doc to see which staff lose access (staff without the Moderator flag) and which moderators cannot take actions (no active staff record). Make sure at least one person is a moderator or holds the admin role, because the role can no longer be set from a profile. A new database's first moderator is set in SQL.
- **Deploy the API and the website together.** If the API goes first, the server pages that load private user data are refused and an already registered user could be sent back to register.
- Granting uses the staff role named `Moderator`. If it is missing from `StaffRoles`, no staff record is created and the screen shows "No active staff record".
- No database script and no new packages were added by this feature.

## 11. Troubleshooting

| Symptom | Likely cause |
|---|---|
| The moderation page says "Your account does not have moderator access." | The user is not flagged Moderator in the API (`Users.Moderator`). Staff or web roles alone are not enough. |
| "Your account has no active staff record..." when taking an action | The moderator has no active row in `Staffs`. Granting on the Moderators screen creates one; or add it in SQL. |
| `/portal/staff/moderators` is a 404 page | The user lacks the web role `staff` or `admin`. |
| No "Moderator Dashboard" in the account menu | The menu needs the web role `moderator` or `admin`. Open `/portal/staff/moderation` directly, or use a notice. |
| A moderator got no notification | Not flagged Moderator, membership banned, or they were the reporter. Check `UserNotifications` (section 4). |
| The bell did not update at once | The live connection was down. It updates on the next page load. |
| A profile edit "ignores" a ban or flag | Intended: only moderators and admins can change those fields, and nobody can change `Moderator` there. |
| Join or portal pages lose data after the update | The API was deployed without the website, or the session cookie is chunked (section 9). |
