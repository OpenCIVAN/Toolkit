# ADR-06: One Render Worker per session; one pipeline per distinct RenderSpec

- **Status:** Accepted
- **Date:** 2026-11-01
- **Source:** `docs/02_ARCHITECTURE.md` §14 (extracted at M0.1; the table there stays the index)

## Context

Load data once; branches with identical render state share.

## Decision

One Render Worker per session; one pipeline per distinct RenderSpec.

## Alternatives

Per-user worker; per-branch pipeline.

## Consequences

See the rationale above and the related sections of `docs/02_ARCHITECTURE.md`. Changing this decision needs a new ADR that supersedes this one and a line in `docs/00_MEMORY.md` §3.
