# Deploy

Docker Compose files (Gateway, Postgres, LiveKit, Caddy) and the Caddyfile. Filled in M0.2. The Render Worker runs natively on Windows (ADR-13), not in Compose.

Copy `env.example` to `.env` and fill it in. Never commit `.env` (Dev Rules §10).
