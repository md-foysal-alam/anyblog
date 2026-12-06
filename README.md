# anyBlog

> **⚠️ Work in Progress (WIP)** — This project is under active development. APIs, UI, and database schema may change without notice. Not production-ready.

anyBlog is a full-stack blogging platform for writing, publishing, and sharing stories. Readers can react, comment, follow authors, and browse public profiles.

## Tech Stack

| Layer    | Stack                                       |
| -------- | ------------------------------------------- |
| Frontend | React 19, Vite, React Router, lucide-react  |
| Backend  | Node.js 20+, Express 5, TypeScript          |
| Database | PostgreSQL (Supabase), Drizzle ORM          |
| Services | Cloudinary (media), Brevo (email), OTP auth |

## Project Structure

```
anyblog/
├── backend/    # Express + Drizzle API (auth, posts, comments, follows, uploads)
└── frontend/   # React SPA (feed, editor, profiles, auth)
```

## Getting Started

**Prerequisites:** Node.js 20+ and a PostgreSQL database.

### Backend

```bash
cd backend
npm install
npm run db:migrate # apply the Drizzle migrations
npm run dev       # http://localhost:5000
```

Create `backend/.env` with:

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
```

### Frontend

```bash
cd frontend
npm install
npm run dev       # http://localhost:5173
```

`frontend/.env` points to the API:

```env
VITE_API_URL=http://localhost:5000/anyblog
```

## Features (in progress)

- Email/password auth with email verification and OTP sign-in
- Draft and published posts with slugs, image uploads, and up to five videos per post
- Reactions, nested comments, follows, and public profiles
- Feed with search, filters, saved posts, and keyboard shortcuts

## License

Apache License 2.0 — see [LICENSE](LICENSE).
