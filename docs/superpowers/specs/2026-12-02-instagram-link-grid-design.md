# Instagram Link Grid — Design Spec

Date: 2026-12-02
Status: Approved by owner, pending written review
Repo: new standalone repository (working name: `instagram-link-grid`)

## 1. Problem

The owner publishes on Instagram and wants each post to point somewhere specific — a landing page,
a signup form, a product page, a donation page — instead of a single link in bio. Instagram
gives one link; this system gives one link per post, shown as a grid on the owner's own domain,
with an admin dashboard where the destination for each post is set.

The grid lives at `yourdomain.com/links`. The domain apex terminates at **Cloudflare**, so the app
is attached as a Worker route on `yourdomain.com/links*`.

## 2. Decisions (owner-confirmed)

| Decision | Choice |
| --- | --- |
| Post source | Auto-sync from the Instagram Graph API |
| Stack | Next.js + Firebase |
| Admin access | Single admin account, email + password |
| Public surface | Top-level grid page; clicking a tile opens its link in a new tab |
| Code location | New standalone repository, deployed to the same domain |
| Image storage | Copy images into Firebase Storage |
| Grid tile treatment | **Option C — image + destination domain under each tile** (domain only, never the full URL) |
| Admin layout | **Option B — card gallery** |
| App host | Cloudflare Workers (OpenNext) |
| Firebase project | New dedicated project (not the kind365 project) |

## 3. Architecture

Next.js 16 (App Router, TypeScript) built with `@opennextjs/cloudflare`, deployed as a Cloudflare
Worker. Firebase provides Auth, Firestore, and Storage in a **new dedicated project**.

One deployment, three surfaces:

| Route | Audience | Purpose |
| --- | --- | --- |
| `/links` | public | Server-rendered grid of posts |
| `/links/admin` | admin only | Card gallery for assigning destinations |
| `/api/sync` | admin only | Runs an Instagram sync (POST) |
| `/api/posts/[id]` | admin only | Updates `targetUrl` / `visible` / `order` |

Module boundaries (each with one responsibility, independently testable):

```
src/
  app/
    page.tsx                 public grid (server component)      -> /links
    admin/page.tsx           admin gallery (server component)    -> /links/admin
    api/sync/route.ts         POST -> runInstagramSync()
    api/posts/[id]/route.ts   PATCH -> updatePostFields()
  lib/
    instagram.ts              Graph API client: fetchMediaPages(), resolveTileImage()
    firebase/
      admin.ts                service-account OAuth token (RS256 via node:crypto)
      firestore.ts            Firestore REST reads/writes
      storage.ts              Storage REST upload
      auth.ts                 ID token verification + admin-email check
    sync.ts                   syncPosts(): the one code path used by cron and button
    urls.ts                   validateTargetUrl(), displayHost()
  components/
    PostCard.tsx              public tile: image + destination domain
    AdminCard.tsx             admin card: image + caption + URL field + menu
```

### Why REST instead of the Firebase Admin SDK

The Admin SDK's gRPC transport is unreliable on Cloudflare Workers. All server-side Firebase access
uses plain REST with a service-account OAuth token minted locally:

- Token: RS256 JWT signed with `node:crypto`, exchanged at
  `https://oauth2.googleapis.com/token` for an access token. Cached until near expiry.
- Firestore: `GET/POST https://firestore.googleapis.com/v1/projects/{project}/databases/(default)/documents/{collection}`
- Storage: `POST https://firebasestorage.googleapis.com/v0/b/{bucket}/o?name=posts/{id}.jpg&uploadType=media`

The browser uses the Firebase **client** SDK for Auth only. No Firestore client SDK on the client —
the grid is server-rendered and admin writes go through server routes.

## 4. Data model

Firestore collection `posts`, document id = Instagram media id (so a re-sync updates in place).

```
posts/{igMediaId}
  igMediaId    string    "1789..."            // document id
  caption      string
  mediaType    string    IMAGE | VIDEO | REELS | CAROUSEL_ALBUM
  permalink    string    https://instagram.com/p/...
  imagePath    string    posts/{igMediaId}.jpg // in Firebase Storage
  imageUrl     string    public download URL
  targetUrl    string    https://...          // OWNER-OWNED
  visible      boolean   true                 // OWNER-OWNED
  order        number    0                    // OWNER-OWNED
  publishedAt  Timestamp
  syncedAt     Timestamp
```

**Field ownership rule (load-bearing):** `targetUrl`, `visible`, and `order` are owner-owned.
A re-sync may **never** write them. It writes only `caption`, `mediaType`, `permalink`,
`imagePath`, `imageUrl`, `publishedAt`, `syncedAt`. Implemented as an explicit field whitelist
in the upsert, not as "read then merge".

`order` defaults to `-publishedAt` (newest first) at first sync, then is owner-owned thereafter.

## 5. Public grid (`/links`)

Option C: each tile is the post image with the destination written beneath it.

- Card = image (square, `object-fit: cover`) + **destination domain only** (link color). The full URL
  is NOT displayed. The domain is derived from `targetUrl` at render time (see `displayHost()` in
  `src/lib/urls.ts`, which returns the hostname without `www.` and falls back to the raw string if
  the URL does not parse).
- The whole card is a single `<a target="_blank" rel="noopener noreferrer">`.
- Responsive columns: 2 on mobile, 3 on tablet, 4 on desktop.
- Card height is even across a row: the domain line has a fixed height and is clamped to one line with
  an ellipsis, so a long hostname cannot stretch a row.
- **Posts with no `targetUrl`, or `visible === false`, are not rendered at all.** A half-configured
  grid never shows a dead or empty tile.
- Server-rendered from Firestore with a short revalidate window: crawlable, and the first paint does
  not wait on a client SDK.

## 6. Admin gallery (`/links/admin`)

Option B: card gallery that visually rhymes with the public grid.

- Cards: image fills the card, caption, date, URL input, `···` menu.
- Menu actions: **hide/show**, **copy link**, **open the Instagram post**.
- URL field sits inside the card; saves on blur or Enter.
- State badge over the image corner: `linked` / `no link` / `hidden`.
- Header: count (`42 synced · 38 linked · 4 without a link`) and a **Sync now** button. There is no
  manual *Add post* button in v1: posts arrive only from the Instagram sync, so a manual add
  would create posts with no Instagram media id to key on.
- Filter chips: **all / needs a link / hidden**.
- Responsive: 1 card on mobile, 2 on tablet, 3–4 on desktop.
- Keyboard navigable; the URL field is reachable by tab without mouse.

### Access control

- Firebase Auth, email + password, one admin account seeded by a script.
- Every admin route and API route verifies the Firebase ID token server-side (via
  `identitytoolkit accounts:lookup`) and checks the email against `ADMIN_EMAIL`.
- A signed-in non-admin receives **403**, not a hidden UI.
- Firestore rules: `posts` is publicly readable; writes are admin-only. All writes go through
  server routes that re-verify the token — the client never writes Firestore directly.

## 7. Sync pipeline

Single code path: `syncPosts()`, used by both triggers.

Source: `GET https://graph.facebook.com/v25.0/{ig-user-id}/media?fields=id,caption,media_type,media_url,permalink,thumbnail_url,timestamp,children{media_url,media_type,thumbnail_url}`,
paginated.

Triggers:

- **Cron Trigger** on the Worker, daily at 06:00 UTC. OpenNext's generated worker exports only
  `fetch`, so the deploy wraps it in `worker/index.ts` that adds a `scheduled()` handler — a
  documented OpenNext pattern.
- **"Sync now"** in the admin header, hitting `/api/sync` and running the same function inline.

Per post:

1. Resolve the tile image: `thumbnail_url` -> `media_url` -> `children[0].media_url`.
   `thumbnail_url` is a square crop, so the grid is uniform by construction.
2. Download it and upload to Storage at `posts/{igMediaId}.jpg`.
3. Upsert the Firestore doc using the owner-field whitelist.

**No server-side resizing.** `sharp` cannot run on Workers (no native binaries), and it is not
needed: Instagram's thumbnail is already a square crop, and CSS crops the rest. Tiles come from
`thumbnail_url` when present.

**Backfill.** The initial import of existing posts runs as a **local Node script** reusing the same
Firestore/Storage modules, so no Worker request has to download dozens of images at once.

**Idempotency.** Keyed by IG media id; running sync twice produces the same state.

### There is no "new post" webhook

Instagram webhooks cover comments, mentions, and story insights only — never new posts. Polling is
the only option, which is why the cron is daily rather than real-time.

## 8. Prerequisites on the owner's side (Meta)

- The Instagram account **must be Business or Creator.** The Graph API does not support personal
  accounts. Switching is free and instant (Instagram settings -> account type). A personal account
  means this sync approach is unavailable and the build would have to switch to manual upload.
- A Meta app with the Instagram product; permissions `instagram_basic` + `pages_read_engagement`
  (or `instagram_business_basic` on the newer Instagram API with Instagram Login).
- A long-lived access token stored as a **Worker secret** (`wrangler secret put`), never in the
  client bundle and never in git.
- The app's domain added to the Firebase Auth authorized-domains list.

## 9. Error handling

- Graph API failure (expired token, permission revoked): the sync reports the error to the caller;
  the cron logs it and keeps the last good state. A failed sync must not clear the grid.
- A single post's image download failing does not abort the sync; that post is skipped and logged,
  and its Firestore doc is left untouched.
- A Firestore/Storage write failure aborts that post's write and leaves prior state intact.
- The public grid renders what is in Firestore; it never calls Instagram at request time, so a
  Meta outage cannot take the page down.

## 10. Testing

- Vitest unit tests on pure functions: `resolveTileImage()` per media type, `validateTargetUrl()`
  (rejects `javascript:`, `data:`, and non-http schemes), and the owner-field whitelist.
- Firestore emulator test proving `targetUrl` / `visible` / `order` survive a re-sync.
- **Negative control:** revert the whitelist logic and confirm the test fails. A green test that
  cannot fail proves nothing.
- Manual browser pass: grid renders; a tile opens the right link; an admin edit persists across a
  sync; a signed-in non-admin gets 403.

## 11. Out of scope for v1

Click analytics, captions on the public grid, categories or filters on the public grid, multiple
admin accounts, scheduled link expiry, per-post short URLs, and link previews.

## 12. Open items

- **Resolved:** the public grid shows only the **destination domain**, never the full URL. The full
  URL still lives in the admin card's URL field and in Firestore; it is just not rendered publicly.
  This keeps pricing pages, private forms, and tracking parameters off the public page while the
  grid still reads as a directory of destinations.
- The apex domain name itself is not recorded in this spec; every path below is written as
  `yourdomain.com` and the real host is substituted at deploy time.
