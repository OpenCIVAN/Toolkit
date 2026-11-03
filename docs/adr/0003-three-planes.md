# ADR-03: Three planes (state / presence / media) + separate voice

- **Status:** Accepted
- **Date:** 2026-11-01
- **Source:** `docs/02_ARCHITECTURE.md` §14 (extracted at M0.1; the table there stays the index)

## Context

Avoid head-of-line blocking; different reliability needs.

## Decision

Three planes (state / presence / media) + separate voice.

## Alternatives

Single socket for everything.

## Consequences

See the rationale above and the related sections of `docs/02_ARCHITECTURE.md`. Changing this decision needs a new ADR that supersedes this one and a line in `docs/00_MEMORY.md` §3.
