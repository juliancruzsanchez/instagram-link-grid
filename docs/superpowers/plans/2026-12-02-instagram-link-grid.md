# Instagram Link Grid Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A public grid on your own domain where every Instagram post opens its own destination link, plus an admin panel to set those links.

**Architecture:** Next.js 16 on Cloudflare Workers (OpenNext) with a new, dedicated Firebase project for Auth, Firestore and Storage. Instagram posts sync from the Graph API through a single `runSync()` path used by both a daily Cron Trigger and a manual button. The sync writes only IG-owned fields — enforced by the Firestore update mask — so the owner's `targetUrl`, `visible` and `order` can never be overwritten.

**Tech Stack:** Next.js 16 (App Router, TypeScript), `@opennextjs/cloudflare`, Firebase (Auth, Firestore, Storage) via REST + a locally minted RS256 service-account token, Instagram Graph API, Vitest, Playwright for the visual check.

## Global Constraints

- Deploy target: Cloudflare Workers, route `yourdomain.com/links*`.
- Firebase: a NEW dedicated project. Never the kind365 project.
- Firebase access from the Worker is REST only. The Admin SDK is banned (gRPC does not run on Workers).
- The public grid shows the **destination domain only**. The full URL is never rendered publicly.
- Only `http:` and `https:` destinations are accepted; `javascript:` and `data:` are rejected.
- The sync may write only: `caption`, `mediaType`, `permalink`, `imageUrl`, `publishedAt`, `syncedAt`.
- The owner may write only: `targetUrl`, `visible`, `order`.
- No server-side image resizing (`sharp` cannot run on Workers). The tile is Instagram's `thumbnail_url`.
- Stories are excluded from the grid.
- The app is mounted with `basePath: "/links"`, so assets and API routes live under the Worker route.
- `next` is pinned to **16.4.5**: 16.5 uses `getMiddlewareConfig`, whose dynamic `require()` of `functions-config-manifest.json` is not patched by `@opennextjs/cloudflare@1.20.19` and answers 500 on every route.
- The browser never reads `NEXT_PUBLIC_*`: the server reads the public Firebase config and passes it to the admin panel as props. Next 16 does not reliably inline those variables into the client bundle, and a missing API key crashes the page.

---

### Task 1: Scaffold and tooling

**Files:** `package.json`, `tsconfig.json`, `tsconfig.worker.json`, `next.config.ts`, `open-next.config.ts`, `wrangler.jsonc`, `worker/index.ts`, `worker/open-next.d.ts`, `vitest.config.ts`, `.env.example`, `.gitignore`

- [x] Next.js 16 + OpenNext + Vitest + `tsx` + `@cloudflare/workers-types` installed.
- [x] `wrangler.jsonc` declares `compatibility_flags: ["nodejs_compat"]`, the `ASSETS` binding and the `0 6 * * *` cron.
- [x] `worker/index.ts` wraps the generated OpenNext handler and adds `scheduled()`.
- [x] The Worker directory is excluded from the app typecheck; `tsconfig.worker.json` type-checks it separately.
- [x] `npm test` and `npx next build` both pass.

### Task 2: Domain logic (pure, tested first)

**Files:** `src/lib/urls.ts`, `src/lib/instagram.ts`, `src/lib/posts.ts`, `src/lib/env.ts`

**Produces:** `validateTargetUrl(raw)`, `displayHost(raw)`, `resolveTileImage(media)`, `isGridEligible(media)`, `fetchAllMedia(options)`, `isPubliclyVisible(post)`, `SYNC_WRITABLE_FIELDS`, `OWNER_WRITABLE_FIELDS`.

- [x] Failing tests for URL validation, domain display, tile-image resolution per media type, pagination.
- [x] Implement until green.
- [x] `resolveTileImage` must never return a `.mp4` URL.
- [x] Commit.

### Task 3: Firebase REST layer

**Files:** `src/lib/firebase/token.ts`, `src/lib/firebase/firestore.ts`, `src/lib/firebase/storage.ts`, `src/lib/firebase/auth.ts`

**Produces:** `getAccessToken(account)`, `mintAssertion(account, now)`, `listPosts(projectId, token)`, `upsertSyncFields(projectId, token, id, values)`, `updateOwnerFields(projectId, token, id, fields)`, `uploadImage(bucket, path, bytes, type, token)`, `publicImageUrl(bucket, path)`, `requireAdmin(header, projectId, adminEmail)`.

- [x] Failing tests: the RS256 JWT verifies, the update masks contain exactly the right fields, the write bodies contain no owner fields.
- [x] Implement until green.
- [x] **Negative control:** add `"targetUrl"` to the sync update mask, confirm the tests fail, revert.
- [x] Commit.

### Task 4: The sync

**Files:** `src/lib/sync.ts`

**Produces:** `runSync(env, deps?) -> { fetched, created, updated, skipped, errors }`.

- [x] Failing tests: a post is created, the owner fields survive a re-sync, a known image is not downloaded twice, a failed image download skips only that post.
- [x] Implement until green.
- [x] Commit.

### Task 5: Public grid

**Files:** `src/app/page.tsx`, `src/components/PostCard.tsx`, `src/app/globals.css`, `src/app/layout.tsx`, `next.config.ts` (basePath `/links`)

- [x] Server-rendered grid, 4/3/2 columns, tile = image + destination domain, whole tile is one link with `target="_blank" rel="noopener noreferrer"`.
- [x] Posts with no destination or `visible: false` are not rendered.
- [x] Playwright screenshot reviewed: 4 fixture posts visible, the unlinked and hidden ones absent.
- [x] Commit.

### Task 6: Admin panel and API

**Files:** `src/app/admin/page.tsx`, `src/app/admin/AdminGallery.tsx`, `src/app/api/posts/route.ts`, `src/app/api/posts/[id]/route.ts`, `src/app/api/sync/route.ts`, `src/lib/firebase/client.ts`, `src/lib/base-path.ts`

- [x] Card gallery: image, caption, date, URL field saving on blur/Enter, state badge, `···` menu (hide/show, copy link, open the Instagram post).
- [x] Filter chips (all / needs a link / hidden), counts, "Sync now", sign out.
- [x] Every API route verifies the ID token and the admin email; a non-admin gets 403.
- [x] `PATCH /api/posts/[id]` validates the destination and writes only owner fields.
- [x] Playwright screenshot reviewed.
- [x] Commit.

### Task 7: Rules and operations

**Files:** `firestore.rules`, `storage.rules`, `scripts/seed-admin.mjs`, `scripts/backfill.ts`

- [x] `posts` is publicly readable, writes denied to clients (the server uses the service account).
- [x] `posts/*.jpg` is publicly readable, writes denied to clients.
- [x] `npm run seed:admin -- <email> <password>` creates the one admin account.
- [x] `npm run backfill` runs the same sync locally for the initial import.
- [x] Commit.

### Task 8: Deploy and document

**Files:** `README.md`, `wrangler.jsonc`

- [x] README covers the Meta app, the Firebase project, the secrets, the route, the backfill and the local development.
- [x] `npx opennextjs-cloudflare build` produces the Worker bundle.
- [x] `npx wrangler dev` serves `/links` (200), `/links/admin` (200) and `/api/posts` (401 without a token).
- [x] The Cron Trigger fires locally (`/cdn-cgi/local/scheduled`) and the sync reports a clear error when the Instagram token is missing.
- [x] `next` pinned to 16.4.5 after 16.5 answered 500 on every route (dynamic `require` of `functions-config-manifest.json`).
- [x] Commit.

## Not covered (needs the owner's accounts)

- Creating the Meta app and the long-lived token.
- Creating the Firebase project, the admin account and the bucket.
- Deploying the Worker and attaching the route to the domain.
