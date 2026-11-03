# ADR-11: Single node, Docker Compose, no Redis

- **Status:** Accepted
- **Date:** 2026-11-01
- **Source:** `docs/02_ARCHITECTURE.md` §14 (extracted at M0.1; the table there stays the index)

## Context

One GPU workstation; Redis adds nothing until there are multiple gateways/workers (§13).

## Decision

Single node, Docker Compose, no Redis.

## Alternatives

Kubernetes; Redis from day one.

## Consequences

See the rationale above and the related sections of `docs/02_ARCHITECTURE.md`. Changing this decision needs a new ADR that supersedes this one and a line in `docs/00_MEMORY.md` §3.
