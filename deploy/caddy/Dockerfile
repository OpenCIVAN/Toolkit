# SPDX-License-Identifier: BSD-3-Clause
# Caddy with an optional DNS provider module for Let's Encrypt DNS-01 (TRD §3, D-012).
FROM caddy:2.10-builder AS build
ARG DNS_MODULE=""
RUN xcaddy build ${DNS_MODULE:+--with ${DNS_MODULE}}

FROM caddy:2.10-alpine
COPY --from=build /usr/bin/caddy /usr/bin/caddy
COPY Caddyfile /etc/caddy/Caddyfile
COPY sites /etc/caddy/sites
