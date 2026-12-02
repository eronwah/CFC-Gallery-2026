# Couples for Christ - Nueva Ecija · Mission Core · Christmas Party 2026

A mobile-first, Lighter Sky Blue event photo gallery and printable QR Card Studio built for **Couples for Christ - Nueva Ecija · Mission Core · Christmas Party 2026 (December 5, 2026)**, backed by its own isolated Google Sheet, Google Drive folder, and Google Apps Script Web App.

---

## Isolated Google Resources (Separate from SFC)

| Resource | Name | ID |
| --- | --- | --- |
| **Google Sheet DB** | `CFC - Nueva Ecija Mission Core Christmas Party 2026 DB` | `1JIZT1VHeKFSq2uxI7sKPvb3L36P4ouHODEzlGOYHyJI` |
| **Google Drive Folder** | `CFC - Nueva Ecija Mission Core Christmas Party 2026 Photos` | `1GC7JLueiK7YmN4l1bE5oxRrAArlP9kaO` |
| **Admin Passcode** | Server-side only in `backend/Code.gs` | `cfc2026ne` |

### Sheet Tabs & Columns
- **`Guests`**: `FirstName | LastName | Nickname`
  - Add your CFC Mission Core attendees starting on Row 2.
  - Guests check in with **First Name** & **Last Name**; if **Nickname** is set (either in the sheet or during login), it is displayed on their posts and `@` mentions; otherwise `FirstName LastName` is shown.
- **`Posts`**: `PostID | Timestamp | GuestName | Caption | ImageURL | DriveFileID | LikesCount | Status | LikedBy`
- **`Comments`**: `CommentID | PostID | Timestamp | GuestName | CommentText | Status | LikesCount | ReplyTo | LikedBy`

---

## Step-by-Step Deployment Guide

### 1. Deploy the New CFC Google Apps Script Backend
1. Go to [script.google.com](https://script.google.com) (signed in as the Google account that owns the CFC Sheet and Drive folder) and click **New project**.
2. Name the project **`CFC Christmas Party 2026 Backend`**.
3. Replace the entire contents of `Code.gs` with **`backend/Code.gs`** from this folder.
4. *(Optional)* In **Project Settings**, check **Show "appsscript.json" manifest file in editor**, and replace `appsscript.json` with **`backend/appsscript.json`**.
5. Click **Save**, select **`setup`** in the top toolbar, and click **Run** once to grant Google Sheets & Drive permissions.
6. Click **Deploy → New deployment → Web app**:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
7. Click **Deploy** and copy the Web App URL ending in **`/exec`**.

### 2. Connect the Frontend to Your Live `/exec` URL
1. Open **`app.js`**.
2. Paste your `/exec` URL into `CONFIG.API_URL` at line 20:
   ```js
   API_URL: 'https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec',
   ```
   *(While `API_URL` is blank, the app runs safely in local demo mode for testing.)*

### 3. Host the Frontend & Print QR Cards
1. Upload the entire folder (`index.html`, `styles.css`, `app.js`, `qr-cards.html`, and `assets/`) to any static host (Vercel, Netlify, GitHub Pages, or Cloudflare Pages).
2. Open **`qr-cards.html`** on your hosted URL (or enter your hosted gallery URL into the **Hosted Gallery URL** field).
3. Use:
   - **`⬇ Download QR PNG`** — downloads only the crisp QR code PNG (`CFC-Christmas-Party-2026-QR-Only.png`).
   - **`⬇ Download Full PNG`** — downloads the complete `1200×1680` printable poster card (`CFC-Christmas-Party-2026-Full-Card.png`) including the circular CFC seal, title, QR code, and instructions.
   - **`🖨️ Print / Save as PDF`** — prints 4 per page (Table Tent) or 2 per page (5×7 Stand).

---

## Features Included
- **Lighter Sky Blue Theme** (`#F5FAFF` ice-sky background, `#0EA5E9` → `#0284C7` cerulean sky blue accents, `#E0F2FE` soft sky pills) with the extracted transparent circular **`assets/cfc-seal.png`** emblem.
- **3–5s Modern Circular Orbital Ring Preloader** that preloads the CFC `Guests` tab directory and feed.
- **Guest Check-In & `● Logged in as [Name]` Pill** in the sticky topbar + Notifications Bell (`🔔`) + Info (`ⓘ`) + Log Out.
- **Camera & Multi-Photo Carousel Upload** (up to 10 swipeable photos per post) with mobile-data `IndexedDB` background queue.
- **Per-Guest Like Counting** (1 heart per unique guest on both posts and comments via `LikedBy`).
- **Always-Open Instagram-Style Comments Sheet** with 0-comment **Quick React** emoji bar, smaller indented **threaded replies** (`View replies` / `Hide replies` when `> 2`), **`@` Mentions** strictly from the `Guests` tab, and **`#` Hashtags** (`#CFCChristmas2026`, `#CFCNuevaEcija`, `#MissionCore`, etc.).
- **Admin Moderation Mode**: Tap the topbar title **5 times** and enter `cfc2026ne` to hide/restore posts or comments and open QR Cards.

---

## Local Verification
```powershell
node --check app.js
node tests/gas-harness.js
```
