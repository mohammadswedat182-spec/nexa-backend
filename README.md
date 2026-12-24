# Nexa Backend

A self-hostable backend platform for web, Android, and iOS applications.

## Status
Initial foundation in progress. The current release establishes the API, dashboard shell, local infrastructure, and CI. Authentication, database APIs, storage, realtime, and SDKs are planned modules—not yet implemented.

## Structure
- `apps/api`: NestJS + TypeScript API
- `apps/dashboard`: Next.js dashboard
- `infrastructure`: local services
- `docs`: architecture and roadmap

## Requirements
Node.js 22+, npm 10+, and Docker Compose.

## Run locally
```bash
npm install
docker compose up -d
npm run dev:api
```
API health: http://localhost:3001/api/v1/health

In another terminal:
```bash
npm run dev:dashboard
```
Dashboard: http://localhost:3000

## License
MIT
