# AGENTS.md

## Project status

- anyBlog is an active WIP full-stack blogging/social platform. Implemented areas: auth, posts/editor, feed/search, comments/reactions/votes, follows/blocks, notifications, profiles, Discuss real-time chat, and Find Blood.
- Community **Groups** live under `frontend/src/pages/Groups/` and the backend `controllers/groups/` module. Public group posts surface in the home feed and groups are searchable. Discuss is actively evolving.
- There is no CI, formatter config, or automated test suite. Verify changes with backend `npm run typecheck` and frontend `npm run lint` / `npm run build` as applicable.

## Codebase exploration

- Use **codebase-memory-mcp** for code exploration and searching: find symbols with `search_graph`, trace callers/callees with `trace_path`, read source with `get_code_snippet`, inspect structure with `get_architecture` / `query_graph`, and validate coverage with `check_index_coverage`. Confirm the project via `list_projects` rather than assuming a project name.
- Fall back to reading files directly (and grep/glob for literals, configs, env files, docs, or non-code content) when the graph is unavailable, stale, incomplete, or insufficient. After relying on graph results, call `check_index_coverage` on the cited paths and read any reported missed ranges directly.

## Layout

- Two independent npm packages with no root `package.json` or workspace config: `backend/` (Express 5 + TypeScript, port 5000) and `frontend/` (React 19 + Vite, port 5173). Run commands from the package directory.
- Backend entrypoint is `backend/server.ts`. API routes are mounted under `/anyblog`; `/health` is outside that prefix and `/anyblog/docs` serves Scalar API docs. `/anyblog/posts` is shared by the reaction, comment, and post routers, and `/anyblog/users` is shared by the block and follow routers, so check mount order in `server.ts` when adding routes.
- Frontend entrypoint is `frontend/src/main.jsx` → `App.jsx`. API calls go through `frontend/src/api/`; `BASE_URL` comes from `VITE_API_URL` and already includes `/anyblog` (default `http://localhost:5000/anyblog`). There is no Vite dev proxy.
- Frontend routes live in `App.jsx` with lazy-loaded pages under `src/pages/`. Discuss pages/hooks/components are under `src/pages/Discuss/` and use a WebSocket in addition to REST calls.

## Commands and verification

- Backend (`cd backend`): `npm run dev`, `npm run start`, `npm run typecheck`, `npm run db:generate`, `npm run db:migrate`, `npm run db:push`.
- Frontend (`cd frontend`): `npm run dev`, `npm run lint`, `npm run build`, `npm run preview`.
- `npm run test:mail -- you@example.com` is a manual smoke test that sends a real Brevo email and needs mail env vars. Do not assume an `npm test` exists.
- `backend/docker-compose.yml` starts both Redis and PostgreSQL (`postgres:18-alpine` + `redis:8-alpine`) with persistent volumes and health checks.

## Backend notes

- ESM TypeScript imports keep explicit `.ts` extensions; runtime is `tsx` and `tsc` is `noEmit`. Do not remove extensions or convert to extensionless imports.
- Controllers/services follow the `controllers/<feature>/<name>.controller.ts` + `.service.ts` split, with singleton exports. Use `AppError` + `asyncHandler`; `errorHandler` returns `{ success: false, message }` and maps Postgres `22P02` → 400 and `23505` → 409. Success responses use `{ success: true, message, data? }`.
- Auth is custom, not Supabase Auth: bcrypt credentials, HMAC OTP, and SHA-256 hashed session tokens checked from the `Authorization: Bearer` header only. `VerifySession` attaches `(req as any).account`; use `optionalSession` for public endpoints with optional viewer context.
- Postgres (`DATABASE_URL`) is required at startup. Redis is optional in development: when `REDIS_URL` is unset or unavailable, caching is skipped and rate limiting falls back to an in-memory store (`middlewares/rateLimit.ts` uses a resilient Redis/memory store).
- DB access is provider-neutral PostgreSQL via Drizzle (`postgres-js`). Supabase is only hosting (README/log wording); do not add Supabase SDK, Auth, Storage, Realtime, PostgREST, or `SUPABASE_*` env dependencies.
- Schema source is `backend/src/anyblog/models/schema.ts`; migrations and snapshots live in `backend/drizzle/`. After changing schema, run `npm run db:generate` then `npm run db:migrate`; avoid hand-editing `drizzle/meta/`.
- Feed/detail post responses use a versioned Redis cache (`controllers/post/post.cache.ts`). Mutations in post/comment/reaction/follow/block/profile services call `invalidatePostServiceCaches()`; call it when adding mutations that affect cached post data.
- Routers sharing the `/anyblog/posts` or `/anyblog/users` mounts must use per-route `VerifySession`, not `router.use(...)`; a whole-router guard would return 401 to guests before `postRouter` can serve public feed/detail routes. Routers with their own mount path (`notificationRouter` at `/notifications`, `discussRouter` at `/discuss`) can guard the whole router.
- Media uploads use Cloudinary (`utils/cloudinary.ts`, `/anyblog/upload/signature`); email uses Brevo's HTTP API (`utils/mailer.ts`). Neither is stubbed.
- API docs live at `/anyblog/docs` (Scalar UI serving `docs/openapi.ts`); when adding or changing endpoints, update the OpenAPI document alongside the route and `schemas/api.schemas.ts`.
- Notifications are created by helper services in `controllers/notification/` (`comment-write.service.ts`, `reaction.service.ts`, `follow.service.ts`) and exposed through `notification.routes.ts` alongside reaction/comment/follow routers.
- Discuss real-time delivery uses the `ws` WebSocket server attached to the HTTP server at `/anyblog/discuss/ws` (`controllers/discuss/discuss.ws.ts`). Browser clients pass the session token as `?token=` on upgrade; the server verifies it with `resolveSessionToken`. Incoming socket events are validated with the shared Discuss Zod schemas and rate limited (60 events/10s per socket, 64KB max payload). Presence is in-memory (`ready` carries `onlineAccountIds`, `presence` broadcasts changes). Socket fan-out is in-memory per process, so multi-instance deployment would require shared pub/sub.
- Find Blood (`controllers/findblood/`) is a verified-session read endpoint over the viewer's followers/following blood groups.

## Frontend notes

- Frontend is `.jsx`/`.js`, not TypeScript. Use the `request()` wrapper in `src/api/base.js` rather than raw `fetch`; it adds the Bearer token, handles `FormData`, and throws `ApiError`. A status `0` means network failure and must not trigger logout.
- Shared UI components live in `src/Components/` (capital `C`). Feed state/hooks are split under `src/pages/Feed/hooks/`; post detail utilities live under `src/pages/PostDetail/utils/`.
- `AuthContext.jsx` persists the session token in `localStorage` under `anyblog_token`; clear it via `signOut`/`clearSession`, not ad hoc.
- Feed saved/read/hidden lists and some preferences are client-side localStorage state in `src/pages/Feed/hooks/`; do not assume they are server-persisted.
- Discuss REST calls live in `src/api/discuss.js`; real-time behavior lives in `src/pages/Discuss/hooks/useDiscussSocket.js` / `useDiscussRealtime.js`.
- `frontend/api/sitemap.js` is a Vercel serverless function served at `/sitemap.xml` via `vercel.json` rewrites. It runs outside Vite and reads `SITE_URL` plus `SITEMAP_API_URL` / `VITE_API_URL` from `process.env`.

## Environment notes

- README documents the current env set, including optional `REDIS_URL`, `DB_POOL_MAX`, `APP_URL`, `APP_NAME`, and `NODE_ENV`. `DATABASE_URL` is required at startup; `OTP_SECRET` is required for OTP flows; `CLIENT_URL` controls CORS and defaults to `http://localhost:5173`.
- `backend/docker-compose.yml` provisions PostgreSQL port `5432` (overridable with `POSTGRES_PORT`) and Redis port `6379`; use it for local full-stack development.
- There is no `SUPABASE_*` or Supabase SDK dependency to configure; use `DATABASE_URL` for Postgres connection.
