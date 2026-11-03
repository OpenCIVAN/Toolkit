# Deploy

Docker Compose for the services on the Windows box (Docker Desktop). The Render Worker runs natively on Windows (ADR-13), not in Compose. Today the stack is only Caddy serving the built client (M0.2); Gateway, Postgres and LiveKit are added in M1.2 and M2.5.

```bash
cp deploy/env.example deploy/.env          # fill it in; never commit .env (Dev Rules §10)
pnpm --filter @civa/client build
docker compose -f deploy/compose.yml --env-file deploy/.env up -d --build
```

## Site modes (`CIVA_SITE_MODE`)

| Mode | URL | Certificate | Works on |
|---|---|---|---|
| `local` (default) | `https://localhost` | Caddy internal CA | Desktop browser only (accept or trust the CA) |
| `domain` | `https://$CIVA_DOMAIN` | Let's Encrypt via DNS-01 | Quest, Vision Pro, desktop |

`domain` mode needs a subdomain whose A record points at the workstation's LAN IP, plus a DNS provider supported by a [caddy-dns](https://github.com/caddy-dns) module. Set `CIVA_DNS_MODULE` (e.g. `github.com/caddy-dns/cloudflare`), `CIVA_DNS_PROVIDER` (e.g. `cloudflare`) and `CIVA_DNS_API_TOKEN`. This closes Q-007.

## Quest without a domain

A headset rejects Caddy's internal CA. Until `domain` mode works, use the Vite dev server over USB. `http://localhost` counts as a secure context, so WebXR works:

```bash
pnpm dev                                   # Vite on :5173
adb reverse tcp:5173 tcp:5173
adb shell am start -a android.intent.action.VIEW -d http://localhost:5173 com.oculus.browser
```
