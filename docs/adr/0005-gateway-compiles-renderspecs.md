# ADR-05: Gateway compiles RenderSpecs; worker is CRDT-free

- **Status:** Accepted
- **Date:** 2026-11-01
- **Source:** `docs/02_ARCHITECTURE.md` §14 (extracted at M0.1; the table there stays the index)

## Context

Single source of truth; simple deterministic renderer input; renderer swappable.

## Decision

Gateway compiles RenderSpecs; worker is CRDT-free.

## Alternatives

Worker as CRDT peer.

## Consequences

See the rationale above and the related sections of `docs/02_ARCHITECTURE.md`. Changing this decision needs a new ADR that supersedes this one and a line in `docs/00_MEMORY.md` §3.
