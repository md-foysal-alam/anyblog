# AGENTS.md

## Layout

- Two independent npm packages with no root `package.json` or workspace config: `backend/` (Express 5 + TypeScript, port 5000) and `frontend/` (React 19 + Vite, port 5173). Run commands from the package directory.
- Backend entrypoint is `backend/server.ts`. API routes are mounted under `/anyblog`; `/health` is outside that prefix. `/anyblog/posts` is shared by the reaction, comment, and post routers, so check mount order in `server.ts` when adding routes.
- Frontend entrypoint is `frontend/src/main.jsx` → `App.jsx`. API calls go through `frontend/src/api/`; `BASE_URL` comes from `VITE_API_URL` and already includes `/anyblog` (default `http://localhost:5000/anyblog`). There is no Vite dev proxy.

## Commands and verification

- Backend (`cd backend`): `npm run dev`, `npm run typecheck`, `npm run db:generate`, `npm run db:migrate`, `npm run db:push`.
- Frontend (`cd frontend`): `npm run dev`, `npm run lint`, `npm run build`.
- No CI workflows, formatter config, or automated test suite exist. `npm run test:mail -- you@example.com` is a manual smoke test that sends a real Brevo email and needs mail env vars. Do not assume an `npm test` exists.

## Backend notes

- ESM TypeScript imports keep explicit `.ts` extensions; runtime is `tsx` and `tsc` is `noEmit`. Do not remove extensions or convert to extensionless imports.
- Controllers/services follow the `controllers/<feature>/<name>.controller.ts` + `.service.ts` split, with singleton default exports. Use `AppError` + `asyncHandler`; `errorHandler` returns `{ success: false, message }` and maps Postgres `22P02` → 400 and `23505` → 409. Success responses use `{ success: true, message, data? }`.
- Auth is custom, not Supabase Auth: bcrypt credentials, HMAC OTP, and SHA-256 hashed session tokens checked from the `Authorization: Bearer` header only. `VerifySession` attaches `(req as any).account`; use `optionalSession` for public endpoints with optional viewer context.
- Postgres (`DATABASE_URL`) is required at startup. Redis is optional in development: when `REDIS_URL` is unset or unavailable, caching is skipped and rate limiting falls back to an in-memory store.
- DB access is provider-neutral PostgreSQL via Drizzle (`postgres-js`). Supabase is only hosting (README/log wording); do not add Supabase SDK, Auth, Storage, Realtime, PostgREST, or `SUPABASE_*` env dependencies.
- Schema source is `backend/src/anyblog/models/schema.ts`; migrations and snapshots live in `backend/drizzle/`. After changing schema, run `npm run db:generate` then `npm run db:migrate`; avoid hand-editing `drizzle/meta/`.
- Feed/detail post responses use a versioned Redis cache (`controllers/post/post.cache.ts`). Mutations in post/comment/reaction/follow/block/profile services call `invalidatePostServiceCaches()`; call it when adding mutations that affect cached post data.
- Routers sharing the `/anyblog/posts` mount must use per-route `VerifySession`, not `router.use(...)`; a whole-router guard would return 401 to guests before `postRouter` can serve public feed/detail routes.
- Media uploads use Cloudinary (`utils/cloudinary.ts`, `/anyblog/upload/signature`); email uses Brevo's HTTP API (`utils/mailer.ts`). Neither is stubbed.
- API docs live at `/anyblog/docs` (Scalar UI serving `docs/openapi.ts`); when adding or changing endpoints, update the OpenAPI document alongside the route and `schemas/api.schemas.ts`.

## Frontend notes

- Frontend is `.jsx`/`.js`, not TypeScript. Use the `request()` wrapper in `src/api/base.js` rather than raw `fetch`; it adds the Bearer token, handles `FormData`, and throws `ApiError`. A status `0` means network failure and must not trigger logout.
- `AuthContext.jsx` persists the session token in `localStorage` under `anyblog_token`; clear it via `signOut`/`clearSession`, not ad hoc.
- `frontend/api/sitemap.js` is a Vercel serverless function served at `/sitemap.xml` via `vercel.json` rewrites. It runs outside Vite and reads `SITE_URL` plus `SITEMAP_API_URL` / `VITE_API_URL` from `process.env`.

## Environment notes

- Backend README env list omits optional vars used in code: `REDIS_URL`, `DB_POOL_MAX`, `APP_URL`, `APP_NAME`, `NODE_ENV`. `CLIENT_URL` controls CORS and defaults to `http://localhost:5173`; `DATABASE_URL` is required.
- `backend/docker-compose.yml` starts only Redis; there is no PostgreSQL container configured yet.
