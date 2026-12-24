# Nexa Backend

A self-hostable backend platform for web, Android, and iOS applications.

## Current release: 0.2.0 (development)

The repository currently includes a NestJS API, Next.js dashboard shell, PostgreSQL/Redis/MinIO local services, Prisma persistence, protected project management, API-key lifecycle endpoints, and email/password authentication with refresh-token rotation.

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
7. Start dashboard in another terminal: `npm run dev:dashboard`.

API health: `http://localhost:3001/api/v1/health`.

## Authentication API

- `POST /api/v1/auth/register` — create account and session.
- `POST /api/v1/auth/login` — sign in.
- `POST /api/v1/auth/refresh` — rotate refresh token.
- `POST /api/v1/auth/logout` — revoke refresh session.
- `GET /api/v1/auth/me` — current account; requires an access token.

Access tokens last 15 minutes. Refresh tokens last 30 days and are stored as SHA-256 hashes; each refresh rotates the token. Passwords are hashed with bcrypt.

## Project control-plane API

Project management routes require `Authorization: Bearer <NEXA_ADMIN_API_KEY>`.

- `GET /api/v1/projects`
- `POST /api/v1/projects`
- `GET /api/v1/projects/:id`
- `PATCH /api/v1/projects/:id`
- `DELETE /api/v1/projects/:id`
- `GET /api/v1/projects/:id/keys`
- `POST /api/v1/projects/:id/keys`
- `DELETE /api/v1/projects/:id/keys/:keyId`

Project API key secrets are returned only once; only their SHA-256 hashes are stored. Never put the platform admin key in browser code.

## Security status

This is an early development release. Public account registration is enabled. Email verification, password reset, rate limiting, per-project membership/roles, and API-key authentication for data-plane requests are not implemented yet. Deploy only in a controlled development environment until those controls are added.

## License

MIT
