# ADR-07: Divergence-aware view-cluster scheduler

- **Status:** Accepted
- **Date:** 2026-11-01
- **Source:** `docs/02_ARCHITECTURE.md` §14 (extracted at M0.1; the table there stays the index)

## Context

Candidate contribution C2. Exact-state sharing and camera clustering are the simple comparator; adaptive benefits and fallback overhead require measurement. Clarified 2026-11-04; the shared-rendering decision is retained.

## Decision

Divergence-aware view-cluster scheduler.

## Alternatives

Fixed per-user streams; exact-state sharing with fixed camera clustering; single shared stream as a constrained reference.

## Consequences

Never merge incompatible render states under budget pressure. Quality violations bypass hysteresis. Stream fan-out does not imply lower aggregate bandwidth. See the rationale above and the related sections of `docs/02_ARCHITECTURE.md`. Changing this decision needs a new ADR that supersedes this one and a line in `docs/00_MEMORY.md` §3.
