# Nexa Backend

A self-hostable backend platform for web, Android, and iOS applications.

## Current release: 0.2.0 (development)

The repository currently includes a NestJS API, a Next.js account dashboard, PostgreSQL/Redis/MinIO local services, Prisma persistence, user-owned project management, API-key lifecycle endpoints, and email/password authentication with refresh-token rotation.

## Requirements

- Node.js 22+
- npm 10+
- Docker Engine/Desktop with Compose

## Local setup

1. Copy `.env.example` to `apps/api/.env`.
2. Replace all three secrets with independent random values of at least 32 characters. For example, generate each with `openssl rand -base64 48`.
3. Start infrastructure: `docker compose up -d`.
4. Install dependencies: `npm install`.
5. Apply migrations: `npm run db:migrate --workspace @nexa/api -- --name init` (existing migrations are applied by Prisma).
6. Start API: `npm run dev:api`.
7. Start dashboard in another terminal: `npm run dev:dashboard` (the dashboard proxies API requests to `http://localhost:3001/api/v1` by default).

API health: `http://localhost:3001/api/v1/health`.

## Authentication API

- `POST /api/v1/auth/register` — create account and session.
- `POST /api/v1/auth/login` — sign in.
- `POST /api/v1/auth/refresh` — rotate refresh token.
- `POST /api/v1/auth/logout` — revoke refresh session.
- `GET /api/v1/auth/me` — current account; requires an access token.

Access tokens last 15 minutes. Refresh tokens last 30 days and are stored as SHA-256 hashes; each refresh rotates the token. Passwords are hashed with bcrypt.

## Project control-plane API

Project management routes require the signed-in user's access token. The dashboard keeps access and refresh tokens in HttpOnly cookies and proxies requests server-side; browser JavaScript never receives either token. Set `NEXA_API_URL` in the dashboard hosting environment to the API base URL when deploying separately.

- `GET /api/v1/projects`
- `POST /api/v1/projects`
- `GET /api/v1/projects/:id`
- `PATCH /api/v1/projects/:id`
- `DELETE /api/v1/projects/:id`
- `GET /api/v1/projects/:id/keys`
- `POST /api/v1/projects/:id/keys`
- `DELETE /api/v1/projects/:id/keys/:keyId`

Project API key secrets are returned only once; only their SHA-256 hashes are stored. Signed-in users can issue, list, and revoke keys for projects they own from the dashboard. Copy a newly issued secret immediately and store it in a secure environment variable; it cannot be recovered from the dashboard. Never put platform administration secrets in browser code.

## Project Storage API

Storage uses the MinIO service configured by `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, and `S3_BUCKET`. Files are stored under opaque, project-scoped object keys; the API never exposes MinIO credentials or permanent object URLs. All routes require the owning user's access token.

- `GET /api/v1/projects/:projectId/storage` — list file metadata.
- `POST /api/v1/projects/:projectId/storage` — upload one multipart field named `file` (maximum 10 MB).
- `GET /api/v1/projects/:projectId/storage/:fileId/download` — download a file as an attachment.
- `DELETE /api/v1/projects/:projectId/storage/:fileId` — delete a file.

Apply the new Prisma migration before using Storage. The dashboard proxy supports multipart uploads and streams downloads without exposing access tokens to browser JavaScript.

## Security status

This is an early development release. Public account registration is enabled. Projects are scoped to their owner account. Email verification, password reset, rate limiting, per-project membership/roles, and API-key authentication for data-plane requests are not implemented yet. Deploy only in a controlled development environment until those controls are added.

## License

MIT
