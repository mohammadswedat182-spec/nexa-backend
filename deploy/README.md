# Deploy Nexa on your own server

This deployment runs the API, PostgreSQL, Redis and MinIO on a server you control. Caddy terminates HTTPS and only exposes ports 80/443. Database, Redis and object storage ports are not published to the public network. Named Docker volumes persist data across container recreation.

## Requirements

- A Linux VPS or dedicated server under your own hosting account (recommended: 2+ vCPU, 4 GB RAM, 40 GB SSD to start).
- A domain name you control, with an A/AAAA record for the server.
- Docker Engine and Docker Compose plugin installed.
- Firewall allows inbound TCP 80 and 443; SSH should be restricted to your own access.

## Configure

1. Clone this repository onto the server.
2. Copy `.env.production.example` to `.env.production`.
3. Set `NEXA_DOMAIN` to the API hostname and point its DNS record to the server.
4. Replace every `REPLACE_...` value with a different, strong random secret. Never commit `.env.production`.
5. Set `CORS_ORIGIN` and `APP_BASE_URL` to the actual dashboard origin. Configure Resend before relying on verification and password-reset email.

Generate secrets on the server with `openssl rand -hex 32`. Use a different value for every secret.

## Start

```sh
docker compose --env-file .env.production -f docker-compose.production.yml up -d --build
```

Check status and logs:

```sh
docker compose --env-file .env.production -f docker-compose.production.yml ps
docker compose --env-file .env.production -f docker-compose.production.yml logs -f api
```

When DNS and firewall are correct, Caddy obtains and renews the HTTPS certificate automatically. The API base URL is:

```
https://YOUR_NEXA_DOMAIN/api/v1
```

Health endpoints: `/api/v1/health` and `/api/v1/health/ready`.

## Backups and security

- Back up PostgreSQL and the `postgres_data` and `minio_data` volumes regularly, and test restores.
- Keep the server OS, Docker images and dependencies updated.
- Restrict SSH, enable a host firewall, and monitor disk space and logs.
- Do not publish PostgreSQL, Redis or MinIO ports to the internet.
- Keep `.env.production` private and outside Git.
- This repository is currently public; do not store credentials, customer data, database dumps or private deployment files in it.

This setup prepares a self-hosted deployment; it does not create or pay for a VPS, register a domain, configure your DNS, or deploy itself. The API URL becomes real only after these steps run successfully on your server.
