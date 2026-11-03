# ADR-02: Server rendering + client reprojection

- **Status:** Accepted
- **Date:** 2026-11-01
- **Source:** `docs/02_ARCHITECTURE.md` §14 (extracted at M0.1; the table there stays the index)

## Context

Client-only can't handle large data on Quest 2; pure video puts network latency in the head-motion loop.

## Decision

Server rendering + client reprojection.

## Alternatives

Client-only rendering (vtk.js); pure video streaming.

## Consequences

See the rationale above and the related sections of `docs/02_ARCHITECTURE.md`. Changing this decision needs a new ADR that supersedes this one and a line in `docs/00_MEMORY.md` §3.
