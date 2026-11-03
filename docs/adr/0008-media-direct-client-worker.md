# ADR-08: Media direct client⇄worker (through Caddy), not relayed by Gateway

- **Status:** Accepted
- **Date:** 2026-11-01
- **Source:** `docs/02_ARCHITECTURE.md` §14 (extracted at M0.1; the table there stays the index)

## Context

Removes a hop and a copy; Gateway stays light.

## Decision

Media direct client⇄worker (through Caddy), not relayed by Gateway.

## Alternatives

Gateway relays frames.

## Consequences

See the rationale above and the related sections of `docs/02_ARCHITECTURE.md`. Changing this decision needs a new ADR that supersedes this one and a line in `docs/00_MEMORY.md` §3.
