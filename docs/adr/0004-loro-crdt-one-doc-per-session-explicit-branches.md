# ADR-04: Loro CRDT, one doc per session, explicit branches

- **Status:** Accepted
- **Date:** 2026-11-01
- **Source:** `docs/02_ARCHITECTURE.md` §14 (extracted at M0.1; the table there stays the index)

## Context

Offline-tolerant co-editing, built-in version history for provenance/time travel, tree container for pipeline DAG. Locks block parallel work.

## Decision

Loro CRDT, one doc per session, explicit branches.

## Alternatives

Yjs (fallback); Automerge; authoritative server state with locks.

## Consequences

See the rationale above and the related sections of `docs/02_ARCHITECTURE.md`. Changing this decision needs a new ADR that supersedes this one and a line in `docs/00_MEMORY.md` §3.
