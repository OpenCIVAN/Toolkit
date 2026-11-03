# ADR-07: Divergence-aware view-cluster scheduler

- **Status:** Accepted
- **Date:** 2026-11-01
- **Source:** `docs/02_ARCHITECTURE.md` §14 (extracted at M0.1; the table there stays the index)

## Context

Core contribution C2; strictly no worse than per-user.

## Decision

Divergence-aware view-cluster scheduler.

## Alternatives

Fixed per-user streams; single shared stream.

## Consequences

See the rationale above and the related sections of `docs/02_ARCHITECTURE.md`. Changing this decision needs a new ADR that supersedes this one and a line in `docs/00_MEMORY.md` §3.
