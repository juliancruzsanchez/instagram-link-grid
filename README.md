# Instagram Link Grid

Every Instagram post gets its own destination link, shown as a grid on your own domain.

- Public grid: `/links` — one tile per post, the destination domain under each image.
- Admin panel: `/links/admin` — sign in, paste a destination URL on any post.
- The posts themselves come from the Instagram Graph API and sync on a schedule.

## How it fits together

| Piece | Where it runs |
| --- | --- |
| Next.js 16 app | Cloudflare Workers (via `@opennextjs/cloudflare`) |
| Admin sign-in | Firebase Auth (email + password, one admin) |
| Posts, links, visibility | Firestore |
| Tile images | Firebase Storage |
| Instagram data | Graph API, polled by a Cron Trigger |

The apex domain terminates at Cloudflare, so the app is attached as a Worker route on
`kind365.app/links*`. The apex itself stays with the `kind365-site` Worker.

### Why the base path matters

Next serves its assets from `/_next/...`. The Worker route only covers `kind365.app/links*`, so
without a base path every stylesheet and script request would fall through to the main kind365
site and the page would render unstyled. The app therefore sets `basePath: "/links"` in
`next.config.ts`, which moves the assets to `/links/_next/...` and the API routes to
`/links/api/...` — all inside the route.

## One-time setup

### 1. Instagram (Meta)

- The account must be **Business or Creator** — the Graph API does not support personal accounts.
- Create a Meta app with the Instagram product and the permissions `instagram_basic` and
  `pages_read_engagement` (or `instagram_business_basic` on the newer Instagram API with
  Instagram Login).
- Create a long-lived access token and note the numeric Instagram user id.

### 2. Firebase

- Create a **new** Firebase project (this app is independent of the kind365 project).
- Enable **Authentication → Email/Password**, then create the one admin account:

  ```bash
  export FIREBASE_API_KEY=...
  npm run seed:admin -- you@example.com "a strong password"
  ```

- Create a **Cloud Firestore** database and a **Storage** bucket, then deploy the rules:

  ```bash
  firebase deploy --only firestore:rules,storage
  ```

- Add the domain to **Authentication → Settings → Authorized domains**.

### 3. Environment

Copy `.env.example` to `.env` and fill it in for local work. On the Worker, the private values
are secrets and the public ones are vars:

```bash
wrangler secret put INSTAGRAM_ACCESS_TOKEN
wrangler secret put FIREBASE_PRIVATE_KEY
wrangler secret put FIREBASE_CLIENT_EMAIL
wrangler secret put ADMIN_EMAIL
```

Put these in `wrangler.jsonc` under `vars`: `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`,
`FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`.

The two Firebase web values are public (they ship in every web app), but they are **not** read
from `NEXT_PUBLIC_*`: the server reads them and passes them to the admin panel as props, because
Next does not reliably inline `NEXT_PUBLIC_*` variables into the client bundle and a missing API
key would take the whole admin page down.

## Deploy

```bash
npm run opennext:deploy
```

That builds and deploys in one step. The `account_id` and the `kind365.app/links*` route are
already in `wrangler.jsonc`.

The Cron Trigger (`0 6 * * *`) is declared in `wrangler.jsonc` and runs the sync once a day. The
OpenNext worker only exports `fetch`, so `worker/index.ts` wraps it and adds the `scheduled`
handler.

## First import

The initial import downloads one image per post, which is too much for a single Worker request.
Run it locally instead:

```bash
npm run backfill
```

## Local development

```bash
npm install
npm run dev      # http://localhost:3000/links
npm test         # unit tests
```

Without Firebase configured the app runs on fixture posts, so the grid and the admin panel can be
worked on immediately. Set `MOCK_ADMIN=1` to open the admin panel without signing in — never set
that on a deployed Worker, it bypasses the admin check.

## The rule that matters

`targetUrl`, `visible` and `order` belong to you. A sync only ever writes `caption`,
`mediaType`, `permalink`, `imageUrl`, `publishedAt` and `syncedAt` — and that is enforced by the
Firestore update mask, not by good intentions. `src/lib/firebase/firestore.test.ts` and
`src/lib/sync.test.ts` prove it.

## A note on the Next.js version

`next` is pinned to **16.4.5** on purpose. Next 16.5 renamed the middleware-manifest loader to
`getMiddlewareConfig`, which reads `functions-config-manifest.json` through a dynamic `require()`.
That require cannot work on Cloudflare Workers, and `@opennextjs/cloudflare@1.20.19` only patches
the older `getMiddlewareManifest` path — so every route answers **500** with 16.5. 16.4.5 is the last
version that works. Remove the pin only once the adapter patches the new path.

## Project layout

```
src/
  app/
    page.tsx               public grid            -> /links
    admin/                 admin gallery          -> /links/admin
    api/posts/             read posts (admin)     -> /links/api/posts
    api/posts/[id]/        update the destination  -> /links/api/posts/:id
    api/sync/              run a sync (admin)     -> /links/api/sync
  lib/
    base-path.ts           the /links mount point
    instagram.ts           Graph API client and tile-image resolution
    sync.ts                the one sync path used by the cron and the button
    urls.ts                destination validation and the domain shown publicly
    posts.ts               the post shape and the owner/sync field split
    data.ts                reading posts for the grid and the panel
    firebase/              REST access: token, firestore, storage, auth
worker/index.ts           the Worker wrapper that adds the Cron Trigger
```