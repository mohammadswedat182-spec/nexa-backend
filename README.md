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

API liveness: `http://localhost:3001/api/v1/health` (confirms the API process is responding). API readiness: `http://localhost:3001/api/v1/health/ready` (executes a lightweight PostgreSQL query and returns HTTP 503 if the database is unavailable).

## Authentication API

- `POST /api/v1/auth/register` — create account and session.
- `POST /api/v1/auth/login` — sign in (requires a verified email).\n- `POST /api/v1/auth/verify-email` — verify an email using the emailed token.\n- `POST /api/v1/auth/resend-verification` — resend verification (generic response).\n- `POST /api/v1/auth/forgot-password` — request a password reset (generic response).\n- `POST /api/v1/auth/reset-password` — set a new password using the emailed token.
- `POST /api/v1/auth/refresh` — rotate refresh token.
- `POST /api/v1/auth/logout` — revoke refresh session.
- `GET /api/v1/auth/me` — current account; requires an access token.
- `GET /api/v1/auth/sessions` — list the signed-in account's sessions (safe metadata only).
- `DELETE /api/v1/auth/sessions/:sessionId` — revoke one active session owned by the signed-in account.

Configure `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and `APP_BASE_URL` to enable email delivery through Resend. Verification links expire after 24 hours; password reset links expire after 1 hour. Tokens are random, stored only as SHA-256 hashes, single-use, and previous outstanding tokens for the same purpose are invalidated when a new one is issued. Password reset revokes all active refresh sessions. The dashboard includes verification, forgot-password, and reset-password pages. Existing accounts are marked verified by the migration to avoid locking out current users.\n\nAccess tokens last 15 minutes. Refresh tokens last 30 days and are stored as SHA-256 hashes; each refresh rotates the token. Passwords are hashed with bcrypt. Revoking a session prevents further refreshes immediately; an already-issued access token can remain valid until its short expiry.

## Project control-plane API

Project management routes require the signed-in user's access token. The dashboard keeps access and refresh tokens in HttpOnly cookies and proxies requests server-side; browser JavaScript never receives either token. Set `NEXA_API_URL` in the dashboard hosting environment to the API base URL when deploying separately.

- `GET /api/v1/projects`
- `POST /api/v1/projects`
- `GET /api/v1/projects/:id`
- `PATCH /api/v1/projects/:id`
- `DELETE /api/v1/projects/:id`
- `GET /api/v1/projects/:id/members` — list the owner and project members.
- `POST /api/v1/projects/:id/members` — add/update a registered account by email; body: `{ "email": "person@example.com", "role": "ADMIN" }` (role defaults to `MEMBER`).
- `DELETE /api/v1/projects/:id/members/:userId` — remove a member.
- `POST /api/v1/projects/:id/invitations` — send a project invitation by email; body: `{ "email": "person@example.com", "role": "MEMBER" }`.
- `GET /api/v1/projects/:id/invitations` — list unexpired pending invitations (owner/admin only; token values are never returned).
- `POST /api/v1/projects/:id/invitations/:invitationId/resend` — issue a fresh token and resend the invitation; the previous invitation is revoked.
- `DELETE /api/v1/projects/:id/invitations/:invitationId` — revoke a pending invitation.
- `POST /api/v1/projects/invitations/accept` — accept a single-use invitation while signed in with the invited, verified email.
- `GET /api/v1/projects/:id/subscription` — read-only subscription lifecycle metadata (billing disabled until a provider is configured).
- `GET /api/v1/projects/:id/invoices` — latest 50 provider-synchronized invoice records; this endpoint does not issue invoices or process payments.
- `GET /api/v1/projects/:id/usage` — current resource usage totals for project managers (owner/admin): document and collection counts, stored file count/bytes, member count, and active API-key count.
- `GET /api/v1/projects/:id/audit-logs` — latest 100 administrative events (owner/admin only).
- `GET /api/v1/projects/:id/keys`
- `POST /api/v1/projects/:id/keys`
- `DELETE /api/v1/projects/:id/keys/:keyId`

The project owner has full control. Owners and admins can add members; only the owner can remove an admin. Members and admins can use their user access token for project-scoped database, storage, and realtime routes. Email invitations are single-use, expire after 7 days, and are stored as SHA-256 token hashes. A recipient must sign in with the same verified email address to accept. Sending and resending require the configured Resend credentials; no delivery is attempted until they are configured. Owners and admins can list pending invitations and revoke or resend them; resending invalidates the previous token and creates a new 7-day invitation. Project settings and API-key management remain owner-only. The project audit log records project creation/updates, API-key creation/revocation, member changes, and invitation sent/accepted/revoked events. It is visible to owners and admins and never stores API key secrets or invitation tokens.

Project API key secrets are returned only once; only their SHA-256 hashes are stored. Signed-in users can issue, list, and revoke keys for projects they own from the dashboard. Copy a newly issued secret immediately and store it in a secure environment variable; it cannot be recovered from the dashboard. Never put platform administration secrets in browser code.

## Project Storage API

Storage uses the MinIO service configured by `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, and `S3_BUCKET`. Files are stored under opaque, project-scoped object keys; the API never exposes MinIO credentials or permanent object URLs. All routes require a project member's access token or a valid project-scoped API key.

- `GET /api/v1/projects/:projectId/storage` — list file metadata.
- `POST /api/v1/projects/:projectId/storage` — upload one multipart field named `file` (maximum 10 MB).
- `GET /api/v1/projects/:projectId/storage/:fileId/download` — download a file as an attachment.
- `DELETE /api/v1/projects/:projectId/storage/:fileId` — delete a file.

Apply the new Prisma migration before using Storage. The dashboard proxy supports multipart uploads and streams downloads without exposing access tokens to browser JavaScript.

## Realtime API (development)

Realtime updates are delivered over Server-Sent Events (SSE). Connect with a valid user access token and ensure the user belongs to the project.

- `GET /api/v1/projects/:projectId/realtime/health` — check the realtime transport.
- `GET /api/v1/projects/:projectId/realtime/events` — open an SSE stream. Send the access token as an `Authorization: Bearer <token>` header (for example, with fetch streaming; native browser EventSource cannot set custom headers).

The stream emits `database.change` events when documents in the project are created, updated, or deleted. Events include project ID, collection, operation, document ID, and the resulting document for create/update. When `REDIS_URL` is configured, API instances distribute events through Redis Pub/Sub; without it, events remain local to one API process. Reconnect and re-fetch data after disconnects; events are not persisted.

## Native SDKs

- Android Kotlin: `packages/android-sdk` (authentication, profile, projects, database CRUD and file upload).
- iOS Swift Package: `packages/ios-sdk` (authentication, profile, projects and database document operations).

See each package README for setup and platform security guidance. These are initial client libraries; feature parity and device-level integration tests are still pending.

## JavaScript / TypeScript SDK

A framework-agnostic SDK is available in `packages/sdk`. It supports browser and modern Node.js runtimes with the Fetch API.

Build it with:

```bash
npm run build:sdk
```

Example:

```ts
import { NexaClient } from '@nexa/sdk';

const nexa = new NexaClient({ baseUrl: 'http://localhost:3001/api/v1' });
const session = await nexa.auth.login({ email: 'you@example.com', password: 'your-password' });
nexa.setAccessToken(session.accessToken);

const projects = await nexa.projects.list();
const projectId = projects[0].id;
const docs = await nexa.database.list(projectId, 'profiles');
```

The SDK provides auth, projects, database documents, storage uploads/downloads, and an authenticated SSE async event stream. Project-scoped API keys can be supplied as the bearer token for database, storage and realtime client operations; the dashboard still requires a user access token. Store tokens securely in the host application; the SDK does not persist credentials automatically. For browser applications, prefer a server-side session or secure HttpOnly cookies rather than localStorage. Do not expose project secrets or administrative credentials in client bundles.

## API request limits

The API applies a shared Redis-backed rate limit of 100 requests per minute per client IP across API instances. The counter and temporary block are updated atomically in Redis, so instances behind a load balancer use the same limit. Set `REDIS_URL` to the shared Redis endpoint (default: `redis://localhost:6379`). If Redis becomes unavailable, the API falls back to a bounded per-process limiter and logs the degraded state; limits are no longer globally coordinated during that outage. Configure trusted proxy handling before relying on client IP limits behind a reverse proxy, and tune limits for your deployment.

## Usage metrics

The project dashboard and `GET /api/v1/projects/:id/usage` endpoint report project resource counters and limits. Default quotas are 10,000 documents, 1 GiB of stored files, and 1,000 files per project. Document creation and file upload reserve quota atomically in PostgreSQL; deletion releases the corresponding counters. Project owners can change limits with `PATCH /api/v1/projects/:id/limits` using any of `maxDocuments`, `maxStorageBytes`, and `maxStorageFiles`. Lowering a limit below current usage is allowed, but new writes remain blocked until usage falls below the configured limit. These controls are resource quotas, not billing. The API also exposes `GET /api/v1/projects/plans/catalog` and `GET /api/v1/projects/:id/plan`. Plan tiers (`FREE`, `PRO`, `BUSINESS`) are currently a catalog and project metadata foundation only: existing projects default to `FREE`, and the project plan endpoint reports the currently configured resource limits. Paid upgrades are disabled; no prices, invoice issuance, subscription activation, or payment processing are enabled. The displayed Pro/Business limits are proposed catalog values and are not automatically applied to projects. A read-only subscription lifecycle record and `GET /api/v1/projects/:id/subscription` endpoint are implemented. `GET /api/v1/projects/:id/invoices` lists up to 50 provider-synchronized invoice records. Billing remains disabled: Nexa does not issue invoices, process payments, or expose an endpoint that can mark a subscription paid.

## Security status

This is an early development release. Public account registration is enabled. Projects are scoped to their owner and authorized members, and project data/storage/realtime routes accept either a valid user access token or a project-scoped API key. Redis-backed shared rate limiting with a bounded local fallback and account session revocation are implemented. Email verification and password reset flows are implemented using Resend; email provider/domain configuration and live delivery must be tested in the deployment environment. Production deployment hardening remains outstanding. Deploy only in a controlled development environment until those controls are added.

## License

MIT
