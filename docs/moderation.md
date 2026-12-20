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

## Code

- `utils/moderation-reports.js` (tests in `utils/moderation-reports.test.js`): builds the report request (site-path links only, no user id) and the error messages.
- `components/moderation/ReportButton.js`: the report button. `pages/portal/staff/moderation/index.js`: the moderation page.

## Deployment notes

Access to the report API is now limited to users flagged Moderator. Before deploying, run the two queries in the API doc to see who loses
access (staff without the flag) and who cannot take actions (moderators without a staff record).
