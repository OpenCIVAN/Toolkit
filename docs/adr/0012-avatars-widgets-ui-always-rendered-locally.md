# ADR-12: Avatars, widgets, UI always rendered locally

- **Status:** Accepted
- **Date:** 2026-11-01
- **Source:** `docs/02_ARCHITECTURE.md` §14 (extracted at M0.1; the table there stays the index)

## Context

Zero-latency interaction; identical across tiers.

## Decision

Avatars, widgets, UI always rendered locally.

## Alternatives

Render everything on server.

## Consequences

See the rationale above and the related sections of `docs/02_ARCHITECTURE.md`. Changing this decision needs a new ADR that supersedes this one and a line in `docs/00_MEMORY.md` §3.
