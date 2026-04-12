# Meditate Together — Setup Guide

**Version 11** | Google Apps Script + Google Sheets  
_Estimated time: 10–15 minutes_

---

## What you'll end up with

- A live web app URL you can share with your group or bookmark on your phone
- All data stored in a Google Sheet in your Google Drive
- No server costs — fully free on Google's infrastructure

---

## Prerequisites

- A Google account (personal or Google Workspace)
- The two files from the `Version11/` folder: `Code.gs` and `index.html`

---

## Step 1 — Create the Google Sheet

1. Go to [sheets.google.com](https://sheets.google.com) and create a **new blank spreadsheet**.
2. Name it something like `Meditate Together DB`.

> All required sheet tabs (users, meditation_logs, group_sessions, etc.) are created automatically the first time the app runs. You do not need to create them manually.

---

## Step 2 — Open the Apps Script Editor

1. In your new spreadsheet, click **Extensions → Apps Script**.
2. The Apps Script editor opens with a default `Code.gs` file.

---

## Step 3 — Add the Backend (Code.gs)

1. In the editor, **select all** the placeholder code in `Code.gs` and delete it.
2. Open `Version11/Code.gs` from your local folder, copy the entire contents, and paste it into the editor.
3. Click the **Save** icon (or press `Ctrl+S` / `Cmd+S`).
4. Name the project `Meditate Together` when prompted.

---

## Step 4 — Add the Frontend (index.html)

1. In the Apps Script editor, click the **+** button next to "Files" in the left sidebar.
2. Select **HTML**.
3. Name the file exactly `index` — do **not** type the `.html` extension (Apps Script adds it automatically).
4. Delete the placeholder content, then open `Version11/index.html`, copy the entire contents, and paste it in.
5. Save the file.

You should now see two files in the left sidebar: `Code.gs` and `index.html`.

---

## Step 5 — Deploy as a Web App

1. Click **Deploy → New deployment** in the top-right of the editor.
2. Click the gear icon ⚙️ next to "Select type" and choose **Web app**.
3. Set the following options:

   | Setting | Value |
   |---|---|
   | Description | Version 11 |
   | Execute as | **Me** |
   | Who has access | **Anyone** |

4. Click **Deploy**.
5. If prompted, click **Authorize access** and complete the Google sign-in flow.
   - You may see a "This app isn't verified" warning — click **Advanced → Go to Meditate Together (unsafe)** to proceed. This is your own script and is safe.
6. Copy the **Web app URL** shown at the end. It looks like:
   `https://script.google.com/macros/s/AKfy.../exec`

This URL is your app. Share it with your meditation group.

---

## Step 6 — Create the First Admin Account

1. Open the web app URL in your browser.
2. Click **Register** and create your account.
3. Go back to your Google Sheet and click the **users** tab (auto-created on first login).
4. Find your row and change the value in the `is_admin` column from `no` to `yes`.
5. Return to the app. You now have admin access.

Admin capabilities include: viewing all users' compliance and streaks, managing group events, and configuring app-wide settings.

---

## Step 7 — Add to Your Phone's Home Screen

**iPhone (Safari):**
1. Open the web app URL in Safari
2. Tap the **Share** button (box with an arrow)
3. Scroll down and tap **Add to Home Screen**
4. Tap **Add**

**Android (Chrome):**
1. Open the web app URL in Chrome
2. Tap the **⋮ menu** in the top-right corner
3. Tap **Add to Home screen → Add**

---

## Admin Settings

Once logged in as admin, go to the **Admin → Settings** tab to configure:

| Setting | Default | Description |
|---|---|---|
| Max log-back days | 1 | How many past days a user can log a session for |

---

## Sheet Structure Reference

These tabs are created automatically. You generally won't need to edit them directly.

| Sheet | Purpose |
|---|---|
| `users` | Registered accounts, display names, avatars, goals, admin flag |
| `meditation_logs` | All morning and evening session logs |
| `group_sessions` | Live and past group meditation sessions |
| `session_participants` | Who joined each group session |
| `group_events` | Scheduled in-person group events |
| `settings` | Admin-configurable app settings |

---

## Demo Mode

The app works **without any backend** in demo mode using browser local storage. Demo mode activates automatically when the app is opened as a plain HTML file (not via the Apps Script URL).

Demo accounts (demo mode only):

| Username | Password |
|---|---|
| `alex` | `demo` |
| `sam` | `demo` |
| `jordan` | `demo` |

---

## Updating to a New Version

1. Replace the contents of `Code.gs` and `index.html` in the Apps Script editor with the new version's files.
2. Click **Deploy → Manage deployments**.
3. Click the **pencil (edit)** icon on the existing deployment.
4. Change the version dropdown to **"New version"**.
5. Click **Deploy**.

The web app URL stays the same — no need to reshare it with your group.

---

## Troubleshooting

**Blank page or "Script function not found"**  
Make sure the HTML file is named exactly `index` (no `.html` in the file name field in the editor).

**Changes to code don't appear after saving**  
Saving the script alone does not update the live app. You must create a new deployment version (see Updating above).

**"Authorization required" errors**  
Re-open the deployment and re-authorize. This can happen after the script is edited. Re-deploy as a new version to reset.

**Users can't access the app**  
Check that "Who has access" is set to **Anyone** in the deployment settings. The "Anyone with Google account" option requires users to be signed into Google to open the URL.

**Logging blocked for past or future dates**  
Future dates are blocked by design. Past-date logging is limited to the admin-configured number of days (default: 1). An admin can increase this under **Admin → Settings**.

**Group sessions not syncing in real time**  
The app polls every 3 seconds. Ensure all participants have an active internet connection.
