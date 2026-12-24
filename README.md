# Nexa Backend

A self-hostable backend platform for web, Android, and iOS applications.

## Current release: 0.2.0

The platform foundation now includes a NestJS API, Next.js dashboard shell, PostgreSQL/Redis/MinIO local services, Prisma persistence, protected project management, and hashed project API-key storage.

## Requirements

- Node.js 22+
- npm 10+
- Docker Engine/Desktop with Compose

## Local setup

1. Copy `.env.example` to `apps/api/.env` and set a unique `NEXA_ADMIN_API_KEY` (at least 32 characters).
2. Start infrastructure: `docker compose up -d`.
3. Install dependencies: `npm install`.
4. Apply the initial database migration: `npm run db:migrate --workspace @nexa/api -- --name init`.
5. Start API: `npm run dev:api`.
6. Start dashboard in another terminal: `npm run dev:dashboard`.

API health: `http://localhost:3001/api/v1/health`.

## Admin API

Project management routes require:
`Authorization: Bearer <NEXA_ADMIN_API_KEY>`

- `GET /api/v1/projects`
- `POST /api/v1/projects`
- `GET /api/v1/projects/:id`
- `PATCH /api/v1/projects/:id`
- `DELETE /api/v1/projects/:id`
- `GET /api/v1/projects/:id/keys`
- `POST /api/v1/projects/:id/keys`
- `DELETE /api/v1/projects/:id/keys/:keyId`

New project API key secrets are returned only once; only their SHA-256 hashes are stored. The admin key is a bootstrap control-plane credential and must never be placed in browser code.

## Important

This is an early development release. Project endpoints are protected by a single platform admin credential; user accounts, workspace-level roles, per-project authorization, and production deployment hardening are not implemented yet.

## License

MIT
