# anyBlog

anyBlog is a full-stack blogging and social platform for writing, publishing, and sharing stories. Readers can react, comment, follow authors, browse public profiles, receive notifications, watch short videos in **Reels**, join community **Groups**, and chat in real time through **Discuss**.

## Current Status

Implemented features:

- **Authentication** — email/password signup and sign-in, email verification, OTP sign-in, password reset, HMAC-hashed OTP codes, SHA-256 hashed session tokens, and logout.
- **Posts** — draft/published posts, Markdown editor with live preview, tags, tagged users, post themes, image/video attachments, post slugs and public URLs (`/:username/post/:slug`), related posts, reactions, and upvotes/downvotes.
- **Reels** — short-video feed and video library, create/edit/delete reels, likes, saves, view/share counts, comments, and comment reactions.
- **Social** — likes, upvotes/downvotes, nested comments with reactions, follows, blocking, public profiles, follower/following lists, notifications with unread counts, and profile editing.
- **Feed & discovery** — infinite feed, search across users, posts, and groups, filters, saved/read/hidden post lists, reader settings, related stories, SEO metadata, and a Vercel sitemap function.
- **Discuss** — real-time 1:1 and group messaging over WebSocket, typing indicators, delivered/read receipts (including per-member group receipts), message reactions, replies, edits/deletes, attachments and voice messages, server-side message search, unread counts, online presence, and group roles/member management.
- **Groups** — community groups with cover photos, public/private privacy, join requests and invites, owner/admin/moderator roles, member management with ban/unban, and a group feed with approval/pinning, votes, reactions, and comments.
- **Find Blood** — blood-group lookup across your followers and following connections, with scope/search filters.
- **Platform** — Redis-backed post caching and rate limiting with in-memory fallback, Cloudinary uploads, Brevo transactional email, health checks, graceful shutdown, and OpenAPI/Scalar API docs at `/anyblog/docs`.

### Testing

The backend includes a Vitest unit suite (`cd backend && npm test`) covering pure utilities, validation/error middleware, and Zod schemas. API flows are verified manually with API clients; `/anyblog/docs` documents the endpoints. `npm run test:mail -- you@example.com` is a manual Brevo email smoke test.

## Tech Stack

| Layer    | Stack                                                                  |
| -------- | ---------------------------------------------------------------------- |
| Frontend | React 19, Vite, React Router, lucide-react, CodeMirror, react-markdown |
| Backend  | Node.js 20+, Express 5, TypeScript, Zod, WebSocket (`ws`)              |
| Database | PostgreSQL (Supabase hosting optional), Drizzle ORM                    |
| Cache    | Redis (optional in development; enables feed cache + rate limiting)    |
| Services | Cloudinary (media), Brevo (email), custom OTP/session auth             |
| API Docs | OpenAPI + Scalar UI at `/anyblog/docs`                                 |

## Project Structure

```
anyblog/
├── backend/    # Express + Drizzle API (auth, posts, comments, follows, notifications, discuss, findblood, uploads)
│   ├── src/anyblog/controllers/  # Feature controllers/services
│   ├── src/anyblog/routes/       # API routers mounted under /anyblog
│   ├── src/anyblog/docs/         # OpenAPI document + Scalar docs router
│   ├── src/anyblog/models/schema.ts
│   └── drizzle/                  # Generated SQL migrations and snapshots
└── frontend/   # React SPA (feed, editor, profiles, dashboard, discuss, auth)
    ├── src/pages/                # Route-level pages (Feed, PostDetail, Discuss, etc.)
    ├── src/Components/           # Shared UI components
    └── api/sitemap.js            # Vercel serverless sitemap generator
```

## Getting Started

**Prerequisites:** Node.js 20+ and PostgreSQL. Redis is optional for local development but recommended for caching and distributed rate limiting.

### Backend

```bash
cd backend
npm install
npm run db:migrate # apply the Drizzle migrations
npm run dev         # http://localhost:5000
```

Optional local Redis and PostgreSQL via Docker:

```bash
cd backend
docker compose up -d
```

Copy `backend/.env.example` to `backend/.env` and fill in real values:

```env
DATABASE_URL=postgres://...
PORT=5000
CLIENT_URL=http://localhost:5173
OTP_SECRET=...

CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...

BREVO_API_KEY=...
MAIL_SENDER_EMAIL=...

# Optional
REDIS_URL=redis://localhost:6379
REDIS_KEY_PREFIX=anyblog:
APP_URL=http://localhost:5173
APP_NAME=anyBlog
DB_POOL_MAX=10
MEETING_BASE_URL=https://meet.jit.si
NODE_ENV=development
```

In production `DATABASE_URL`, `OTP_SECRET`, `REDIS_URL`, and `CLIENT_URL` are required at boot. `CLIENT_URL` accepts a comma-separated list of explicit allowed origins; wildcard CORS is rejected in production. Missing recommended production variables (`APP_URL`, Brevo, Cloudinary) are logged as a startup warning so degraded features are visible. `GET /health` checks PostgreSQL connectivity and returns `503` when the database is unreachable. `frontend/.env.example` documents the matching frontend and sitemap variables.

Useful endpoints:

- API base: `http://localhost:5000/anyblog`
- API docs: `http://localhost:5000/anyblog/docs`
- Health check: `http://localhost:5000/health`

Backend scripts:

| Command                                | Description                            |
| -------------------------------------- | -------------------------------------- |
| `npm run dev`                          | Start API in watch mode                |
| `npm run start`                        | Start API once                         |
| `npm run typecheck`                    | Type-check TypeScript (`tsc --noEmit`) |
| `npm test`                             | Run Vitest unit tests once             |
| `npm run test:watch`                   | Run Vitest in watch mode               |
| `npm run db:generate`                  | Generate Drizzle migration from schema |
| `npm run db:migrate`                   | Apply migrations                       |
| `npm run db:push`                      | Push schema directly to the database   |
| `npm run test:mail -- you@example.com` | Manual Brevo email smoke test          |

### Frontend

```bash
cd frontend
npm install
npm run dev       # http://localhost:5173
```

Copy `frontend/.env.example` to `frontend/.env` and set the API and public site URLs:

```env
VITE_API_URL=http://localhost:5000/anyblog
VITE_SITE_URL=https://anyblog.cardostation.site
SITE_URL=https://anyblog.cardostation.site
SITEMAP_API_URL=http://localhost:5000/anyblog
```

`VITE_SITE_URL` is injected into canonical/Open Graph tags at build time. For the Vercel sitemap function (`frontend/api/sitemap.js`), set `SITE_URL` and `SITEMAP_API_URL` (or `VITE_API_URL`) in the deployment environment; `/sitemap.xml` is rewritten to that function by `vercel.json`.

Frontend scripts:

| Command           | Description              |
| ----------------- | ------------------------ |
| `npm run dev`     | Start Vite dev server    |
| `npm run build`   | Build production bundle  |
| `npm run preview` | Preview production build |
| `npm run lint`    | Run ESLint               |

## API Overview

All API routes are mounted under `/anyblog` except `/health`:

- **Auth** — `/signup`, `/signin`, `/signin/verify-otp`, `/forgot-password`, `/reset-password`, `/verify-email`, `/me` (GET/DELETE account), `/logout`, `/sessions` (list/revoke one/revoke all)
- **Posts** — `/posts` CRUD, feed, related posts, voting, public post lookup
- **Reels** — `/reels` list/detail, CRUD, video library, reactions, saves, views, shares, comments, and comment reactions
- **Interactions** — post reactions, comments, comment reactions, follows, blocks
- **Users** — `/user/:username`, followers, following, `/findblood`
- **Groups** — `/groups` discovery/create, `/groups/:slug` details/update/delete, join/leave, member/role/request management, and group posts, comments, and reactions
- **Notifications** — list, unread count, mark read, delete
- **Discuss** — `/discuss` contacts, conversations, groups, messages, replies, reactions, attachments/voice notes, server-side message search, read/delivered state (including per-member group receipts), online presence, delete direct chats, WebSocket at `/anyblog/discuss/ws` (ticket or legacy token auth, Origin-checked, schema-validated, per-socket + per-account rate limited, 64KB frames, Redis pub/sub fan-out)
- **Moderation** — `/moderation/reports` create/list/update reports, `/moderation/actions` remove content or suspend/unsuspend users, `/moderation/audit-logs`; roles and suspension are enforced by session auth. Bootstrap roles with `npm run role:set -- <email> <user|moderator|admin>`
- **Uploads** — `/upload/signature` for signed Cloudinary uploads
- **Profile** — `/profile` update with avatar upload
- **Search** — `/search` across users and published posts

Observability and background jobs: emails and media cleanup run through a transactional outbox + BullMQ worker; `GET /metrics` exposes Prometheus metrics and requires `METRICS_TOKEN` in production (otherwise the endpoint is hidden); `GET /health/live` is a liveness probe and `GET /health` checks PostgreSQL/Redis. In production `DATABASE_URL`, `OTP_SECRET`, `REDIS_URL`, and `CLIENT_URL` are required at startup.

See `/anyblog/docs` for the full request/response reference.

## License

Apache License 2.0 — see [LICENSE](LICENSE).
